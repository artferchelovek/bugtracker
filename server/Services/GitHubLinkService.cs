using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using server.Data;

namespace server.Services
{
    public class GitHubLinkService
    {
        public static readonly TimeSpan RequestLifetime = TimeSpan.FromMinutes(10);

        private readonly AppDbContext _db;
        private readonly HttpClient _http;

        public GitHubLinkService(AppDbContext db, HttpClient http)
        {
            _db = db;
            _http = http;
        }

        public async Task<(string Url, string BrowserToken)> StartAsync(
            GitHubLinkSettings settings, Guid userId, string sessionStamp, CancellationToken ct)
        {
            var state = NewSecret();
            var browser = NewSecret();
            var verifier = NewSecret();
            var expiresAt = DateTime.UtcNow.Add(RequestLifetime);

            await _db.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO "GitHubLinkRequests" ("UserId", "StateHash", "BrowserHash", "SessionStamp", "CodeVerifier", "ExpiresAt")
                VALUES ({userId}, {Hash(state)}, {Hash(browser)}, {sessionStamp}, {verifier}, {expiresAt})
                ON CONFLICT ("UserId") DO UPDATE SET
                    "StateHash" = EXCLUDED."StateHash",
                    "BrowserHash" = EXCLUDED."BrowserHash",
                    "SessionStamp" = EXCLUDED."SessionStamp",
                    "CodeVerifier" = EXCLUDED."CodeVerifier",
                    "ExpiresAt" = EXCLUDED."ExpiresAt"
                """, ct);

            var challenge = WebEncoders.Base64UrlEncode(SHA256.HashData(Encoding.ASCII.GetBytes(verifier)));
            var url = QueryHelpers.AddQueryString("https://github.com/login/oauth/authorize", new Dictionary<string, string?>
            {
                ["client_id"] = settings.ClientId,
                ["redirect_uri"] = settings.RedirectUri.AbsoluteUri,
                ["state"] = state,
                ["code_challenge"] = challenge,
                ["code_challenge_method"] = "S256"
            });
            return (url, browser);
        }

        public async Task<string> CompleteAsync(GitHubLinkSettings settings, string? state,
            string? browserToken, string? code, bool denied, CancellationToken ct)
        {
            if (state?.Length != 43 || browserToken?.Length != 43)
            {
                return "invalid_state";
            }

            var stateHash = Hash(state);
            var browserHash = Hash(browserToken);
            var now = DateTime.UtcNow;
            var pending = _db.GitHubLinkRequests.Where(r => r.StateHash == stateHash
                && r.BrowserHash == browserHash);
            var request = await pending.AsNoTracking().SingleOrDefaultAsync(r => r.ExpiresAt > now, ct);
            if (request == null)
            {
                return "invalid_state";
            }

            if (denied || string.IsNullOrWhiteSpace(code) || code.Length > 512)
            {
                return await pending.ExecuteDeleteAsync(ct) == 1
                    ? (denied ? "denied" : "invalid_code")
                    : "invalid_state";
            }

            GitHubProfile? profile;
            try
            {
                profile = await GetProfileAsync(settings, code, request.CodeVerifier, ct);
            }
            catch (Exception ex) when (!ct.IsCancellationRequested
                && ex is HttpRequestException or OperationCanceledException or JsonException)
            {
                profile = null;
            }

            if (profile is not { Id: > 0, Login.Length: > 0 and <= 100 })
            {
                return await pending.ExecuteDeleteAsync(ct) == 1 ? "github_unavailable" : "invalid_state";
            }

            await using var transaction = await _db.Database.BeginTransactionAsync(ct);
            now = DateTime.UtcNow;
            if (await pending.Where(r => r.ExpiresAt > now).ExecuteDeleteAsync(ct) != 1)
            {
                return "invalid_state";
            }

            var user = await _db.Users.AsNoTracking().SingleOrDefaultAsync(u => u.Id == request.UserId && u.IsActive, ct);
            if (user == null || AuthService.GetSessionStamp(user) != request.SessionStamp)
            {
                await transaction.CommitAsync(ct);
                return "invalid_state";
            }

            if (user.GitHubUserId.HasValue && user.GitHubUserId != profile.Id)
            {
                await transaction.CommitAsync(ct);
                return "already_linked";
            }

            try
            {
                var updated = await _db.Users.Where(u => u.Id == user.Id && u.IsActive
                    && u.PasswordHash == user.PasswordHash && u.GitHubUserId == user.GitHubUserId)
                    .ExecuteUpdateAsync(setters => setters
                        .SetProperty(u => u.GitHubUserId, (long?)profile.Id)
                        .SetProperty(u => u.GitHubLogin, profile.Login), ct);
                await transaction.CommitAsync(ct);
                return updated == 1 ? "linked" : "invalid_state";
            }
            catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation
                && ex.ConstraintName == "IX_Users_GitHubUserId")
            {
                await transaction.RollbackAsync(ct);
                await pending.ExecuteDeleteAsync(ct);
                return "github_account_taken";
            }
        }

        public async Task UnlinkAsync(Guid userId, CancellationToken ct)
        {
            await using var transaction = await _db.Database.BeginTransactionAsync(ct);
            await _db.GitHubLinkRequests.Where(r => r.UserId == userId).ExecuteDeleteAsync(ct);
            await _db.Users.Where(u => u.Id == userId && u.IsActive)
                .ExecuteUpdateAsync(setters => setters
                    .SetProperty(u => u.GitHubUserId, (long?)null)
                    .SetProperty(u => u.GitHubLogin, (string?)null), ct);
            await transaction.CommitAsync(ct);
        }

        private async Task<GitHubProfile?> GetProfileAsync(
            GitHubLinkSettings settings, string code, string verifier, CancellationToken ct)
        {
            using var exchange = new HttpRequestMessage(HttpMethod.Post, "https://github.com/login/oauth/access_token");
            exchange.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
            exchange.Content = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["client_id"] = settings.ClientId,
                ["client_secret"] = settings.ClientSecret,
                ["redirect_uri"] = settings.RedirectUri.AbsoluteUri,
                ["code"] = code,
                ["code_verifier"] = verifier
            });

            using var tokenResponse = await _http.SendAsync(exchange, ct);
            if (!tokenResponse.IsSuccessStatusCode)
            {
                return null;
            }

            var token = await tokenResponse.Content.ReadFromJsonAsync<GitHubToken>(ct);
            if (string.IsNullOrWhiteSpace(token?.AccessToken))
            {
                return null;
            }

            using var profile = new HttpRequestMessage(HttpMethod.Get, "https://api.github.com/user");
            profile.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/vnd.github+json"));
            profile.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token.AccessToken);
            profile.Headers.Add("X-GitHub-Api-Version", "2026-03-10");
            using var profileResponse = await _http.SendAsync(profile, ct);
            return profileResponse.IsSuccessStatusCode
                ? await profileResponse.Content.ReadFromJsonAsync<GitHubProfile>(ct)
                : null;
        }

        private static string NewSecret() => WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
        private static string Hash(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));

        private record GitHubToken([property: JsonPropertyName("access_token")] string? AccessToken);
        private record GitHubProfile(long Id, string? Login);
    }
}
