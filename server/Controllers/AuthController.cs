using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using System.Threading.RateLimiting;
using server.DTOs;
using server.Services;

namespace server.Controllers
{
    [ApiController]
    [Route("api/auth")]
    public class AuthController : ControllerBase
    {
        private readonly IAuthService _authService;
        private readonly EmailAccountService _emailAccounts;
        private readonly PasswordResetQueue _passwordResetQueue;
        private readonly LoginAttemptLimiter _loginAttempts;

        public AuthController(IAuthService authService, EmailAccountService emailAccounts, PasswordResetQueue passwordResetQueue,
            LoginAttemptLimiter loginAttempts)
        {
            _authService = authService;
            _emailAccounts = emailAccounts;
            _passwordResetQueue = passwordResetQueue;
            _loginAttempts = loginAttempts;
        }

        [HttpPost("complete-registration")]
        [EnableRateLimiting("email-auth")]
        [ProducesResponseType(StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
        public async Task<IActionResult> CompleteRegistrationAsync([FromBody] CompleteRegistrationDto dto, CancellationToken ct)
        {
            var result = await _emailAccounts.CompleteRegistrationAsync(dto, ct);
            return result switch
            {
                EmailAccountResult.Success => StatusCode(StatusCodes.Status201Created),
                EmailAccountResult.LoginTaken => Conflict(new { Code = "login_taken" }),
                EmailAccountResult.EmailTaken => Conflict(new { Code = "email_taken" }),
                EmailAccountResult.InvalidPassword => BadRequest(new { Code = "invalid_password" }),
                EmailAccountResult.InvalidProfile => BadRequest(new { Code = "invalid_profile" }),
                _ => BadRequest(new { Code = "invalid_token" })
            };
        }

        [HttpPost("forgot-password")]
        [EnableRateLimiting("email-auth")]
        [ProducesResponseType(StatusCodes.Status202Accepted)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
        public IActionResult ForgotPassword([FromBody] ForgotPasswordDto dto)
        {
            if (!_passwordResetQueue.TryEnqueue(dto.Email))
            {
                return StatusCode(StatusCodes.Status429TooManyRequests);
            }

            return Accepted(new { Message = "Если аккаунт существует, мы отправили письмо." });
        }

        [HttpPost("reset-password")]
        [EnableRateLimiting("email-auth")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
        public async Task<IActionResult> ResetPasswordAsync([FromBody] ResetPasswordDto dto, CancellationToken ct)
        {
            var result = await _emailAccounts.ResetPasswordAsync(dto, ct);
            return result switch
            {
                EmailAccountResult.Success => NoContent(),
                EmailAccountResult.InvalidPassword => BadRequest(new { Code = "invalid_password" }),
                _ => BadRequest(new { Code = "invalid_token" })
            };
        }

        [HttpPost("login")]
        [EnableRateLimiting("login-ip")]
        [ProducesResponseType(typeof(LoginResponseDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
        public async Task<IActionResult> LoginAsync([FromBody] LoginDto? dto)
        {
            if (dto == null || !ModelState.IsValid)
            {
                return BadRequest();
            }

            using var attempt = _loginAttempts.Acquire(dto.Login);
            if (!attempt.IsAcquired)
            {
                Response.Headers.RetryAfter = attempt.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter)
                    ? Math.Ceiling(retryAfter.TotalSeconds).ToString(System.Globalization.CultureInfo.InvariantCulture)
                    : "60";
                return StatusCode(StatusCodes.Status429TooManyRequests, new { Code = "login_rate_limited" });
            }

            var response = await _authService.LoginAsync(dto);
            if (response == null)
            {
                return Unauthorized(new { Message = "Неверный логин или пароль, либо аккаунт деактивирован." });
            }

            return Ok(response);
        }

        [Authorize]
        [HttpGet("me")]
        [ProducesResponseType(typeof(UserDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetMeAsync()
        {
            var userIdClaim = User.FindFirst("sub")?.Value;
            var roleClaim = User.FindFirst("role")?.Value;

            if (userIdClaim == null || !Guid.TryParse(userIdClaim, out var userId) || roleClaim == null)
            {
                return Unauthorized();
            }

            var user = await _authService.GetCurrentUserAsync(userId, roleClaim);
            if (user == null)
            {
                return NotFound();
            }

            return Ok(user);
        }
    }
}
