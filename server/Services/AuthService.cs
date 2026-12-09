using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.IdentityModel.Tokens;
using server.DTOs;
using server.Models;
using server.Repositories;

namespace server.Services
{
    public class AuthService : IAuthService
    {
        private readonly IAuthRepository _repository;
        private readonly IConfiguration _configuration;

        public AuthService(IAuthRepository repository, IConfiguration configuration)
        {
            _repository = repository;
            _configuration = configuration;
        }

        public async Task<LoginResponseDto?> LoginAsync(LoginDto dto)
        {
            if (string.IsNullOrWhiteSpace(dto.Login) || string.IsNullOrWhiteSpace(dto.Password))
            {
                return null;
            }

            var user = await _repository.GetUserByLoginAsync(dto.Login.Trim());
            if (user == null || !user.IsActive || !BCrypt.Net.BCrypt.Verify(dto.Password, user.PasswordHash))
            {
                return null;
            }

            return new LoginResponseDto
            {
                Token = GenerateJwtToken(user),
                User = ToDto(user)
            };
        }

        public async Task<UserDto?> GetCurrentUserAsync(Guid userId, string role)
        {
            var user = await _repository.GetUserByIdAsync(userId);
            return user != null && user.IsActive && user.Role.ToString() == role ? ToDto(user) : null;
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
                RegisteredByLogin = user.RegisteredBy?.Login,
                GitHubLogin = user.GitHubLogin
            };
        }

        public static string GetSessionStamp(User user)
        {
            return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(user.PasswordHash)));
        }

        private string GenerateJwtToken(User user)
        {
            var secretKey = _configuration["Jwt:SecretKey"]
                ?? _configuration["Jwt:Key"]
                ?? throw new InvalidOperationException("JWT SecretKey is not configured.");

            var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secretKey));
            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var claims = new List<Claim>
            {
                new Claim("sub", user.Id.ToString()),
                new Claim("login", user.Login),
                new Claim("role", user.Role.ToString()),
                new Claim("email", user.Email),
                new Claim("session_stamp", GetSessionStamp(user))
            };

            var expirationMinutes = int.TryParse(_configuration["Jwt:AccessTokenExpirationMinutes"], out var minutes)
                ? minutes
                : 1440;

            var jwt = new JwtSecurityToken(
                issuer: null,
                audience: null,
                claims: claims,
                expires: DateTime.UtcNow.AddMinutes(expirationMinutes),
                signingCredentials: creds
            );

            return new JwtSecurityTokenHandler().WriteToken(jwt);
        }
    }
}
