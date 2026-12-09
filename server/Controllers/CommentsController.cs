using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using server.DTOs;
using server.Services;

namespace server.Controllers
{
    [ApiController]
    [ServiceFilter(typeof(ProjectMembershipFilter), Order = -2100)]
    [ServiceFilter(typeof(GitHubProjectAccessFilter))]
    [Route("api/software/{softwareId:guid}/tickets/{ticketId:guid}/comments")]
    [Authorize(Roles = "Tester,Developer")]
    public class CommentsController : ControllerBase
    {
        private readonly ICommentService _service;

        public CommentsController(ICommentService service)
        {
            _service = service;
        }

        [HttpPost]
        [ProducesResponseType(typeof(CommentDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> AddCommentAsync(Guid softwareId, Guid ticketId, [FromBody] CreateCommentDto dto)
        {
            return ExecuteActionAsync(userId => _service.AddCommentAsync(softwareId, ticketId, dto, userId), StatusCodes.Status201Created);
        }

        [HttpPut("{commentId:guid}")]
        [ProducesResponseType(typeof(CommentDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> EditCommentAsync(Guid softwareId, Guid ticketId, Guid commentId, [FromBody] UpdateCommentDto dto)
        {
            return ExecuteActionAsync(userId => _service.EditCommentAsync(softwareId, ticketId, commentId, dto, userId));
        }

        [HttpDelete("{commentId:guid}")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteOwnCommentAsync(Guid softwareId, Guid ticketId, Guid commentId)
        {
            var userId = GetCurrentUserId();
            try
            {
                var deleted = await _service.DeleteOwnCommentAsync(softwareId, ticketId, commentId, userId);
                if (!deleted)
                {
                    return NotFound(new { Message = "Комментарий не найден в указанном тикете." });
                }
                return Ok(new { Message = "Комментарий успешно удалён." });
            }
            catch (UnauthorizedAccessException ex)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { Message = ex.Message });
            }
        }

        [HttpPost("{commentId:guid}/reactions")]
        [ProducesResponseType(typeof(CommentDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> ToggleReactionAsync(Guid softwareId, Guid ticketId, Guid commentId, [FromBody] ToggleReactionDto dto)
        {
            return ExecuteActionAsync(userId => _service.ToggleReactionAsync(softwareId, ticketId, commentId, dto, userId));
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
