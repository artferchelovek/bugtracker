using Microsoft.EntityFrameworkCore;
using Npgsql;
using server.DTOs;
using server.Models;
using server.Models.Enums;
using server.Repositories;

namespace server.Services
{
    public class AdminService : IAdminService
    {
        private readonly IAdminRepository _repository;

        public AdminService(IAdminRepository repository)
        {
            _repository = repository;
        }

        public async Task<UserDto> RegisterUserAsync(CreateUserDto dto, Guid adminId)
        {
            var login = dto.Login.Trim();
            var email = dto.Email?.Trim() ?? string.Empty;

            var roleName = dto.Role.Trim();
            if (!Enum.TryParse<UserRole>(roleName, true, out var role) ||
                !string.Equals(roleName, role.ToString(), StringComparison.OrdinalIgnoreCase) ||
                !Enum.IsDefined(role))
            {
                throw new InvalidOperationException("Роль должна быть Tester, Developer или Admin.");
            }

            if (await _repository.LoginExistsAsync(login))
            {
                throw new InvalidOperationException("Пользователь с таким логином уже существует.");
            }

            if (!string.IsNullOrWhiteSpace(email) && await _repository.EmailExistsAsync(email))
            {
                throw new InvalidOperationException("Пользователь с таким email уже существует.");
            }

            var admin = await _repository.GetAdminByIdAsync(adminId)
                ?? throw new InvalidOperationException("Администратор не найден.");

            var member = new User
            {
                Login = login,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password),
                FullName = dto.FullName.Trim(),
                Email = email,
                Position = dto.Position?.Trim() ?? string.Empty,
                Role = role,
                RegisteredBy = admin
            };

            _repository.AddUser(member);
            await SaveUserAsync();

            return ToDto(member);
        }

        public async Task<List<UserDto>> GetUsersAsync()
        {
            var users = await _repository.GetAllUsersAsync();
            return users.Select(ToDto).ToList();
        }

        public async Task<UserDto?> UpdateUserAsync(Guid id, UpdateUserDto dto, Guid adminId)
        {
            if (await _repository.GetAdminByIdAsync(adminId) == null)
            {
                throw new UnauthorizedAccessException();
            }

            var user = await _repository.GetUserByIdAsync(id);
            if (user == null)
            {
                return null;
            }

            var login = dto.Login?.Trim();
            var fullName = dto.FullName?.Trim();
            var email = dto.Email?.Trim();
            if (login is { Length: < 3 } || fullName is { Length: < 2 })
            {
                throw new InvalidOperationException("Логин должен содержать минимум 3 символа, полное имя — минимум 2.");
            }

            if (login != null && await _repository.LoginExistsAsync(login, id))
            {
                throw new InvalidOperationException("Пользователь с таким логином уже существует.");
            }

            if (email is { Length: > 0 } && await _repository.EmailExistsAsync(email, id))
            {
                throw new InvalidOperationException("Пользователь с таким email уже существует.");
            }

            user.Login = login ?? user.Login;
            user.FullName = fullName ?? user.FullName;
            user.Email = email ?? user.Email;
            user.Position = dto.Position?.Trim() ?? user.Position;
            await SaveUserAsync();

            return ToDto(user);
        }

        public async Task<bool> DeactivateUserAsync(Guid id)
        {
            var user = await _repository.GetUserByIdAsync(id);
            if (user == null || user.Role == UserRole.Admin)
            {
                return false;
            }

            user.IsActive = false;
            await _repository.SaveChangesAsync();

            return true;
        }
        private async Task SaveUserAsync()
        {
            try
            {
                await _repository.SaveChangesAsync();
            }
            catch (DbUpdateException ex) when (
                ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: "IX_Users_Login" or "IX_Users_Login_Lower" })
            {
                throw new InvalidOperationException("Пользователь с таким логином уже существует.", ex);
            }
            catch (DbUpdateException ex) when (
                ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: "IX_Users_NormalizedEmail" })
            {
                throw new InvalidOperationException("Пользователь с таким email уже существует.", ex);
            }
        }

        private static UserDto ToDto(User user)
        {
            return new UserDto
            {
                Id = user.Id,
                Login = user.Login,
                FullName = user.FullName,
                Email = user.Email,
                Position = user.Position,
                Role = user.Role.ToString(),
                IsActive = user.IsActive,
                RegisteredByLogin = user.RegisteredBy?.Login
            };
        }
    }
}
