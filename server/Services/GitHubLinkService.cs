using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using server.Data;
using server.DTOs;

namespace server.Services
{
    public class GitHubLinkService
    {
        public static readonly TimeSpan RequestLifetime = TimeSpan.FromMinutes(10);

        private readonly AppDbContext _db;
        private readonly HttpClient _http;
        private readonly IDataProtector _protector;

        public GitHubLinkService(AppDbContext db, HttpClient http, IDataProtectionProvider protection)
        {
            _db = db;
            _http = http;
            _protector = protection.CreateProtector("BugTracker.GitHub.UserTokens.v1");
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
                ["scope"] = "offline_access",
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
            GitHubToken? token;
            try
            {
                token = await RequestTokenAsync(settings, new Dictionary<string, string>
                {
                    ["redirect_uri"] = settings.RedirectUri.AbsoluteUri,
                    ["code"] = code,
                    ["code_verifier"] = request.CodeVerifier
                }, ct);
                profile = string.IsNullOrWhiteSpace(token?.AccessToken)
                    ? null
                    : await GetAsync<GitHubProfile>("/user", token.AccessToken, ct);
            }
            catch (Exception ex) when (!ct.IsCancellationRequested
                && ex is HttpRequestException or OperationCanceledException or JsonException)
            {
                token = null;
                profile = null;
            }

            if (profile is not { Id: > 0, Login.Length: > 0 and <= 100 }
                || string.IsNullOrWhiteSpace(token?.AccessToken))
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
                var protectedTokens = ProtectTokens(user.Id, token);
                var updated = await _db.Users.Where(u => u.Id == user.Id && u.IsActive
                    && u.PasswordHash == user.PasswordHash && u.GitHubUserId == user.GitHubUserId)
                    .ExecuteUpdateAsync(setters => setters
                        .SetProperty(u => u.GitHubUserId, (long?)profile.Id)
                        .SetProperty(u => u.GitHubLogin, profile.Login)
                        .SetProperty(u => u.GitHubProtectedTokens, protectedTokens), ct);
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
                    .SetProperty(u => u.GitHubLogin, (string?)null)
                    .SetProperty(u => u.GitHubProtectedTokens, (string?)null), ct);
            await transaction.CommitAsync(ct);
        }

        public async Task<IReadOnlyList<GitHubRepositoryDto>?> GetRepositoriesAsync(
            GitHubLinkSettings settings, Guid userId, CancellationToken ct)
        {
            var token = await GetAccessTokenAsync(settings, userId, ct);
            if (token == null)
            {
                return null;
            }

            var repositories = new Dictionary<long, GitHubRepositoryDto>();
            for (var page = 1; ; page++)
            {
                var installations = await GetAsync<InstallationPage>($"/user/installations?per_page=100&page={page}", token, ct);
                foreach (var installation in installations.Installations)
                {
                    for (var repoPage = 1; ; repoPage++)
                    {
                        RepositoryPage result;
                        try
                        {
                            result = await GetAsync<RepositoryPage>(
                                $"/user/installations/{installation.Id}/repositories?per_page=100&page={repoPage}", token, ct);
                        }
                        catch (HttpRequestException ex) when (ex.StatusCode == HttpStatusCode.NotFound)
                        {
                            break;
                        }

                        foreach (var repository in result.Repositories)
                        {
                            repositories[repository.Id] = repository;
                        }

                        if (result.Repositories.Count < 100 || (long)repoPage * 100 >= result.TotalCount)
                        {
                            break;
                        }
                    }
                }

                if (installations.Installations.Count < 100 || (long)page * 100 >= installations.TotalCount)
                {
                    return repositories.Values.OrderBy(r => r.FullName, StringComparer.OrdinalIgnoreCase).ToList();
                }
            }
        }

        internal async Task<string?> GetAccessTokenAsync(GitHubLinkSettings settings, Guid userId, CancellationToken ct)
        {
            var protectedTokens = await _db.Users.Where(u => u.Id == userId && u.IsActive)
                .Select(u => u.GitHubProtectedTokens).SingleOrDefaultAsync(ct);
            var tokens = ReadTokens(userId, protectedTokens);
            if (tokens == null || HasValidAccessToken(tokens))
            {
                return tokens?.AccessToken;
            }

            await using var transaction = await _db.Database.BeginTransactionAsync(ct);
            var users = await _db.Users.FromSqlInterpolated(
                $"SELECT * FROM \"Users\" WHERE \"Id\" = {userId} AND \"IsActive\" FOR UPDATE")
                .AsNoTracking().ToListAsync(ct);
            var user = users.SingleOrDefault();
            tokens = ReadTokens(userId, user?.GitHubProtectedTokens);
            if (tokens == null || HasValidAccessToken(tokens))
            {
                return tokens?.AccessToken;
            }

            if (string.IsNullOrWhiteSpace(tokens.RefreshToken) || tokens.RefreshExpiresAt <= DateTime.UtcNow)
            {
                return null;
            }

            var renewed = await RequestTokenAsync(settings, new Dictionary<string, string>
            {
                ["grant_type"] = "refresh_token",
                ["refresh_token"] = tokens.RefreshToken
            }, ct);
            if (string.IsNullOrWhiteSpace(renewed?.AccessToken))
            {
                return null;
            }

            var updated = ProtectTokens(userId, renewed);
            await _db.Users.Where(u => u.Id == userId)
                .ExecuteUpdateAsync(setters => setters.SetProperty(u => u.GitHubProtectedTokens, updated), ct);
            await transaction.CommitAsync(ct);
            return renewed.AccessToken;
        }

        private static bool HasValidAccessToken(StoredTokens tokens)
        {
            return tokens.AccessExpiresAt == null || tokens.AccessExpiresAt > DateTime.UtcNow.AddMinutes(1);
        }

        private string ProtectTokens(Guid userId, GitHubToken token)
        {
            var now = DateTime.UtcNow;
            var tokens = new StoredTokens(token.AccessToken!, token.RefreshToken,
                token.ExpiresIn is int expires ? now.AddSeconds(expires) : null,
                token.RefreshExpiresIn is int refreshExpires ? now.AddSeconds(refreshExpires) : null);
            return _protector.CreateProtector(userId.ToString()).Protect(JsonSerializer.Serialize(tokens));
        }

        private StoredTokens? ReadTokens(Guid userId, string? value)
        {
            if (value == null)
            {
                return null;
            }

            try
            {
                return JsonSerializer.Deserialize<StoredTokens>(_protector.CreateProtector(userId.ToString()).Unprotect(value));
            }
            catch (Exception ex) when (ex is CryptographicException or JsonException)
            {
                return null;
            }
        }

        private async Task<GitHubToken?> RequestTokenAsync(
            GitHubLinkSettings settings, Dictionary<string, string> fields, CancellationToken ct)
        {
            fields["client_id"] = settings.ClientId;
            fields["client_secret"] = settings.ClientSecret;
            using var exchange = new HttpRequestMessage(HttpMethod.Post, "https://github.com/login/oauth/access_token");
            exchange.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
            exchange.Content = new FormUrlEncodedContent(fields);

            using var tokenResponse = await _http.SendAsync(exchange, ct);
            if (tokenResponse.StatusCode == HttpStatusCode.BadRequest && fields.ContainsKey("refresh_token"))
            {
                return null;
            }

            tokenResponse.EnsureSuccessStatusCode();
            return await tokenResponse.Content.ReadFromJsonAsync<GitHubToken>(ct);
        }

        internal async Task<T> GetAsync<T>(string path, string? token, CancellationToken ct, T? noContent = null) where T : class
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, "https://api.github.com" + path);
            request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/vnd.github+json"));
            if (token != null)
            {
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            }
            request.Headers.Add("X-GitHub-Api-Version", "2026-03-10");
            using var response = await _http.SendAsync(request, ct);
            response.EnsureSuccessStatusCode();
            if (response.StatusCode == HttpStatusCode.NoContent && noContent != null)
            {
                return noContent;
            }
            return await response.Content.ReadFromJsonAsync<T>(ct) ?? throw new JsonException("Missing GitHub response.");
        }

        private static string NewSecret() => WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
        private static string Hash(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));

        private record GitHubToken(
            [property: JsonPropertyName("access_token")] string? AccessToken,
            [property: JsonPropertyName("refresh_token")] string? RefreshToken,
            [property: JsonPropertyName("expires_in")] int? ExpiresIn,
            [property: JsonPropertyName("refresh_token_expires_in")] int? RefreshExpiresIn);
        private record StoredTokens(string AccessToken, string? RefreshToken, DateTime? AccessExpiresAt, DateTime? RefreshExpiresAt);
        private record GitHubProfile(long Id, string? Login);
        private record Installation(long Id);
        private record InstallationPage([property: JsonPropertyName("total_count")] int TotalCount, List<Installation> Installations);
        private record RepositoryPage([property: JsonPropertyName("total_count")] int TotalCount, List<GitHubRepositoryDto> Repositories);
    }
}
