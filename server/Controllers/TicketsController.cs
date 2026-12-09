using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using server.DTOs;
using server.Services;

namespace server.Controllers
{
    [ApiController]
    [ServiceFilter(typeof(ProjectMembershipFilter), Order = -2100)]
    [ServiceFilter(typeof(GitHubProjectAccessFilter))]
    [Route("api/software/{softwareId:guid}/tickets")]
    [Authorize]
    public class TicketsController : ControllerBase
    {
        private readonly ITicketService _service;

        public TicketsController(ITicketService service)
        {
            _service = service;
        }

        [HttpGet]
        [ProducesResponseType(typeof(List<TicketListItemDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> GetTicketsAsync(Guid softwareId, [FromQuery] TicketFilterDto filter)
        {
            return ExecuteActionAsync(userId => _service.GetTicketsAsync(softwareId, userId, filter));
        }

        [HttpGet("summary")]
        [ProducesResponseType(typeof(TicketSummaryDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> GetSummaryAsync(Guid softwareId)
        {
            return ExecuteActionAsync(userId => _service.GetSummaryAsync(softwareId, userId));
        }

        [HttpGet("{id:guid}")]
        [ProducesResponseType(typeof(TicketDetailsDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetTicketByIdAsync(Guid softwareId, Guid id)
        {
            var userId = GetCurrentUserId();
            try
            {
                var result = await _service.GetTicketByIdAsync(softwareId, id, userId);
                if (result == null)
                {
                    return NotFound(new { Message = "Тикет не найден в выбранном проекте." });
                }
                return Ok(result);
            }
            catch (UnauthorizedAccessException ex)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { Message = ex.Message });
            }
        }

        [HttpPost]
        [Authorize(Roles = "Tester")]
        [ProducesResponseType(typeof(TicketDetailsDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> CreateTicketAsync(Guid softwareId, [FromBody] CreateTicketDto dto)
        {
            return ExecuteActionAsync(userId => _service.CreateTicketAsync(softwareId, dto, userId), StatusCodes.Status201Created);
        }

        [HttpPost("{id:guid}/publish")]
        [Authorize(Roles = "Tester")]
        [ProducesResponseType(typeof(TicketDetailsDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> PublishTicketAsync(Guid softwareId, Guid id)
        {
            return ExecuteActionAsync(userId => _service.PublishTicketAsync(softwareId, id, userId));
        }

        [HttpPut("{id:guid}")]
        [Authorize(Roles = "Tester")]
        [ProducesResponseType(typeof(TicketDetailsDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> UpdateTicketAsync(Guid softwareId, Guid id, [FromBody] UpdateTicketDto dto)
        {
            return ExecuteActionAsync(userId => _service.UpdateTicketAsync(softwareId, id, dto, userId));
        }

        [HttpDelete("{id:guid}")]
        [Authorize(Roles = "Tester")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteTicketAsync(Guid softwareId, Guid id)
        {
            var userId = GetCurrentUserId();
            try
            {
                var deleted = await _service.DeleteTicketAsync(softwareId, id, userId);
                if (!deleted)
                {
                    return NotFound(new { Message = "Тикет не найден в выбранном проекте." });
                }
                return Ok(new { Message = "Тикет успешно удалён." });
            }
            catch (UnauthorizedAccessException ex)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { Message = ex.Message });
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { Message = ex.Message });
            }
        }

        [HttpPost("{id:guid}/take")]
        [Authorize(Roles = "Developer")]
        [ProducesResponseType(typeof(TicketDetailsDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> TakeTicketInWorkAsync(Guid softwareId, Guid id)
        {
            return ExecuteActionAsync(userId => _service.TakeTicketInWorkAsync(softwareId, id, userId));
        }

        [HttpPost("{id:guid}/submit-fix")]
        [Authorize(Roles = "Developer")]
        [ProducesResponseType(typeof(TicketDetailsDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> SubmitFixAsync(Guid softwareId, Guid id, [FromBody] SubmitFixDto dto)
        {
            return ExecuteActionAsync(userId => _service.SubmitFixAsync(softwareId, id, dto, userId, HttpContext.RequestAborted));
        }

        [HttpPost("{id:guid}/reject")]
        [Authorize(Roles = "Developer")]
        [ProducesResponseType(typeof(TicketDetailsDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> RejectTicketAsync(Guid softwareId, Guid id, [FromBody] RejectTicketDto dto)
        {
            return ExecuteActionAsync(userId => _service.RejectTicketAsync(softwareId, id, dto, userId));
        }

        [HttpPost("{id:guid}/verify/close")]
        [Authorize(Roles = "Tester")]
        [ProducesResponseType(typeof(TicketDetailsDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> CloseTicketAsync(Guid softwareId, Guid id, [FromBody] CloseTicketDto dto)
        {
            return ExecuteActionAsync(userId => _service.CloseTicketAsync(softwareId, id, dto, userId));
        }

        [HttpPost("{id:guid}/verify/return")]
        [Authorize(Roles = "Tester")]
        [ProducesResponseType(typeof(TicketDetailsDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> ReturnToWorkAsync(Guid softwareId, Guid id, [FromBody] TicketReasonDto dto)
        {
            return ExecuteActionAsync(userId => _service.ReturnToWorkAsync(softwareId, id, dto, userId));
        }

        [HttpPost("{id:guid}/verify/accept-rejection")]
        [Authorize(Roles = "Tester")]
        [ProducesResponseType(typeof(TicketDetailsDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> AcceptRejectionAsync(Guid softwareId, Guid id)
        {
            return ExecuteActionAsync(userId => _service.AcceptRejectionAsync(softwareId, id, userId));
        }

        [HttpPost("{id:guid}/verify/reopen")]
        [Authorize(Roles = "Tester")]
        [ProducesResponseType(typeof(TicketDetailsDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> ReopenTicketAsync(Guid softwareId, Guid id, [FromBody] TicketReasonDto dto)
        {
            return ExecuteActionAsync(userId => _service.ReopenTicketAsync(softwareId, id, dto, userId));
        }

        private async Task<IActionResult> ExecuteActionAsync<T>(Func<Guid, Task<T>> action, int successStatusCode = StatusCodes.Status200OK)
        {
            var userId = GetCurrentUserId();
            try
            {
                var result = await action(userId);
                return StatusCode(successStatusCode, result);
            }
            catch (KeyNotFoundException ex)
            {
                return NotFound(new { Message = ex.Message });
            }
            catch (UnauthorizedAccessException ex)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { Message = ex.Message });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { Message = ex.Message });
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { Message = ex.Message });
            }
        }

        private Guid GetCurrentUserId()
        {
            var claimValue = User.FindFirst("sub")?.Value;
            if (Guid.TryParse(claimValue, out var userId))
            {
                return userId;
            }
            return Guid.Empty;
        }
    }
}
