using System.Net.Mail;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using server.DTOs;
using server.Services;

namespace server.Controllers
{
    [Authorize(Roles = "Admin")]
    [ApiController]
    [Route("api/admin")]
    public class AdminController : ControllerBase
    {
        private readonly IAdminService _service;
        private readonly EmailAccountService _emailAccounts;

        public AdminController(IAdminService service, EmailAccountService emailAccounts)
        {
            _service = service;
            _emailAccounts = emailAccounts;
        }

        [HttpPost("invitations")]
        [ProducesResponseType(StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
        public async Task<IActionResult> InviteUserAsync([FromBody] CreateInvitationDto dto, CancellationToken ct)
        {
            if (!Guid.TryParse(User.FindFirst("sub")?.Value, out var adminId))
            {
                return Unauthorized();
            }

            try
            {
                var result = await _emailAccounts.InviteAsync(dto, adminId, ct);
                return result switch
                {
                    EmailAccountResult.Success => StatusCode(StatusCodes.Status201Created),
                    EmailAccountResult.EmailTaken => Conflict(new { Code = "email_taken" }),
                    EmailAccountResult.InvalidRole => BadRequest(new { Code = "invalid_role" }),
                    _ => Forbid()
                };
            }
            catch (Exception ex) when (!ct.IsCancellationRequested
                && ex is SmtpException or OperationCanceledException or InvalidOperationException)
            {
                return StatusCode(StatusCodes.Status503ServiceUnavailable, new { Code = "invitation_unavailable" });
            }
        }

        [HttpGet("users")]
        [ProducesResponseType(typeof(List<UserDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        public async Task<IActionResult> GetUsersAsync()
        {
            var users = await _service.GetUsersAsync();
            return Ok(users);
        }

        [HttpPost("users")]
        [ProducesResponseType(typeof(UserDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        public async Task<IActionResult> RegisterUserAsync([FromBody] CreateUserDto dto)
        {
            if (!Guid.TryParse(User.FindFirst("sub")?.Value, out var adminId))
            {
                return Unauthorized(new { Message = "Идентификатор администратора не найден в токене." });
            }

            try
            {
                var user = await _service.RegisterUserAsync(dto, adminId);
                return StatusCode(201, user);
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { Message = ex.Message });
            }
        }

        [HttpPut("users/{id:guid}")]
        [ProducesResponseType(typeof(UserDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateUserAsync(Guid id, [FromBody] UpdateUserDto dto)
        {
            if (!Guid.TryParse(User.FindFirst("sub")?.Value, out var adminId))
            {
                return Unauthorized();
            }

            try
            {
                var user = await _service.UpdateUserAsync(id, dto, adminId);
                return user == null ? NotFound() : Ok(user);
            }
            catch (UnauthorizedAccessException)
            {
                return Forbid();
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { Message = ex.Message });
            }
        }

        [HttpPut("users/{id:guid}/deactivate")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeactivateUserAsync(Guid id)
        {
            var success = await _service.DeactivateUserAsync(id);
            if (!success)
            {
                return NotFound(new { Message = "Пользователь не найден." });
            }

            return Ok(new { Message = "Пользователь успешно деактивирован." });
        }
    }
}
