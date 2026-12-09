using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using server.Data;
using server.DTOs;
using server.Models;
using server.Models.Enums;

namespace server.Services
{
    public enum EmailAccountResult
    {
        Success,
        Forbidden,
        InvalidRole,
        InvalidToken,
        InvalidProfile,
        InvalidPassword,
        LoginTaken,
        EmailTaken
    }

    public class EmailAccountService
    {
        private readonly AppDbContext _db;
        private readonly IEmailService _email;

        public EmailAccountService(AppDbContext db, IEmailService email)
        {
            _db = db;
            _email = email;
        }

        public async Task<EmailAccountResult> InviteAsync(CreateInvitationDto dto, Guid adminId, CancellationToken ct)
        {
            var roleName = dto.Role.Trim();
            if (!Enum.TryParse<UserRole>(roleName, true, out var role)
                || !string.Equals(roleName, role.ToString(), StringComparison.OrdinalIgnoreCase)
                || !Enum.IsDefined(role))
            {
                return EmailAccountResult.InvalidRole;
            }

            var email = NormalizeEmail(dto.Email);
            var token = NewToken();
            await using var transaction = await _db.Database.BeginTransactionAsync(ct);
            await LockEmailAsync(email, ct);

            if (!await _db.Users.AnyAsync(u => u.Id == adminId && u.IsActive && u.Role == UserRole.Admin, ct))
            {
                return EmailAccountResult.Forbidden;
            }

            if (await _db.Users.AnyAsync(u => EF.Property<string>(u, "NormalizedEmail") == email, ct))
            {
                return EmailAccountResult.EmailTaken;
            }

            await _db.UserInvitations.Where(i => i.Email == email && i.UsedAt == null)
                .ExecuteDeleteAsync(ct);
            _db.UserInvitations.Add(new UserInvitation
            {
                Email = email,
                Role = role,
                InvitedById = adminId,
                TokenHash = Hash(token),
                ExpiresAt = DateTime.UtcNow.AddHours(24)
            });
            await _db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);

            await _email.SendInvitationAsync(email, token, ct);
            return EmailAccountResult.Success;
        }

        public async Task<EmailAccountResult> CompleteRegistrationAsync(CompleteRegistrationDto dto, CancellationToken ct)
        {
            var login = dto.Login.Trim();
            var fullName = $"{dto.FirstName.Trim()} {dto.LastName.Trim()}";
            if (login.Length < 3 || fullName.Length > 200)
            {
                return EmailAccountResult.InvalidProfile;
            }
            if (!ValidPassword(dto.Password))
            {
                return EmailAccountResult.InvalidPassword;
            }

            var hash = Hash(dto.Token);
            var email = await _db.UserInvitations.Where(i => i.TokenHash == hash)
                .Select(i => i.Email).SingleOrDefaultAsync(ct);
            if (email == null)
            {
                return EmailAccountResult.InvalidToken;
            }

            await using var transaction = await _db.Database.BeginTransactionAsync(ct);
            await LockEmailAsync(email, ct);
            var now = DateTime.UtcNow;
            var invitation = await _db.UserInvitations.SingleOrDefaultAsync(
                i => i.TokenHash == hash && i.UsedAt == null && i.ExpiresAt > now, ct);
            if (invitation == null)
            {
                return EmailAccountResult.InvalidToken;
            }

            if (await _db.Users.AnyAsync(u => EF.Property<string>(u, "NormalizedEmail") == email, ct))
            {
                return EmailAccountResult.EmailTaken;
            }

            var normalizedLogin = login.ToLowerInvariant();
            if (await _db.Users.AnyAsync(u => u.Login.ToLower() == normalizedLogin, ct))
            {
                return EmailAccountResult.LoginTaken;
            }

            _db.Users.Add(new User
            {
                Email = email,
                Login = login,
                FullName = fullName,
                Position = dto.Position.Trim(),
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password),
                Role = invitation.Role,
                RegisteredById = invitation.InvitedById
            });
            invitation.UsedAt = now;
            try
            {
                await _db.SaveChangesAsync(ct);
                await transaction.CommitAsync(ct);
                return EmailAccountResult.Success;
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException
                { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: "IX_Users_Login" or "IX_Users_Login_Lower" })
            {
                return EmailAccountResult.LoginTaken;
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException
                { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: "IX_Users_NormalizedEmail" })
            {
                return EmailAccountResult.EmailTaken;
            }
        }

        public async Task SendPasswordResetAsync(string address, CancellationToken ct)
        {
            var email = NormalizeEmail(address);
            var userId = await _db.Users.Where(u => u.IsActive && EF.Property<string>(u, "NormalizedEmail") == email)
                .Select(u => (Guid?)u.Id).SingleOrDefaultAsync(ct);
            if (userId == null)
            {
                return;
            }

            var token = NewToken();
            await using var transaction = await _db.Database.BeginTransactionAsync(ct);
            var user = await LockUserAsync(userId.Value, ct);
            if (user == null || !user.IsActive || NormalizeEmail(user.Email) != email)
            {
                return;
            }

            var now = DateTime.UtcNow;
            var recentExpiry = now.AddMinutes(29);
            if (await _db.PasswordResetTokens.AnyAsync(t => t.UserId == user.Id && t.Email == email
                && t.UsedAt == null && t.ExpiresAt > recentExpiry, ct))
            {
                return;
            }

            await _db.PasswordResetTokens.Where(t => t.UserId == user.Id && t.UsedAt == null)
                .ExecuteDeleteAsync(ct);
            _db.PasswordResetTokens.Add(new PasswordResetToken
            {
                UserId = user.Id,
                Email = email,
                TokenHash = Hash(token),
                ExpiresAt = now.AddMinutes(30)
            });
            await _db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            await _email.SendPasswordResetAsync(user.Email, token, ct);
        }

        public async Task<EmailAccountResult> ResetPasswordAsync(ResetPasswordDto dto, CancellationToken ct)
        {
            if (!ValidPassword(dto.Password))
            {
                return EmailAccountResult.InvalidPassword;
            }

            var hash = Hash(dto.Token);
            var userId = await _db.PasswordResetTokens.Where(t => t.TokenHash == hash)
                .Select(t => (Guid?)t.UserId).SingleOrDefaultAsync(ct);
            if (userId == null)
            {
                return EmailAccountResult.InvalidToken;
            }

            await using var transaction = await _db.Database.BeginTransactionAsync(ct);
            var user = await LockUserAsync(userId.Value, ct);
            var now = DateTime.UtcNow;
            if (user == null || !user.IsActive)
            {
                return EmailAccountResult.InvalidToken;
            }

            var email = NormalizeEmail(user.Email);
            if (!await _db.PasswordResetTokens.AnyAsync(
                t => t.TokenHash == hash && t.Email == email && t.UsedAt == null && t.ExpiresAt > now, ct))
            {
                return EmailAccountResult.InvalidToken;
            }

            user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password);
            await _db.PasswordResetTokens.Where(t => t.UserId == user.Id && t.UsedAt == null)
                .ExecuteUpdateAsync(setters => setters.SetProperty(t => t.UsedAt, now), ct);
            await _db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return EmailAccountResult.Success;
        }

        private Task LockEmailAsync(string email, CancellationToken ct)
        {
            return _db.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT pg_advisory_xact_lock(hashtextextended({email}, 0))", ct);
        }

        private async Task<User?> LockUserAsync(Guid userId, CancellationToken ct)
        {
            var users = await _db.Users.FromSqlInterpolated(
                $"SELECT * FROM \"Users\" WHERE \"Id\" = {userId} FOR UPDATE").ToListAsync(ct);
            return users.SingleOrDefault();
        }

        private static string NewToken() => WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
        private static string Hash(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
        private static string NormalizeEmail(string email) => email.Trim().ToLowerInvariant();
        private static bool ValidPassword(string password) => Encoding.UTF8.GetByteCount(password) <= 72;
    }
}
