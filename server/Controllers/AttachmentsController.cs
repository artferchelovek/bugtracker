using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using server.DTOs;
using server.Services;

namespace server.Controllers
{
    [ApiController]
    [ServiceFilter(typeof(ProjectMembershipFilter), Order = -2100)]
    [ServiceFilter(typeof(GitHubProjectAccessFilter))]
    [Route("api/software/{softwareId:guid}/tickets/{ticketId:guid}/attachments")]
    [Authorize(Roles = "Tester,Developer")]
    public class AttachmentsController : ControllerBase
    {
        private readonly IAttachmentService _service;

        public AttachmentsController(IAttachmentService service)
        {
            _service = service;
        }

        [HttpGet]
        [ProducesResponseType(typeof(List<AttachmentDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> GetAttachmentsAsync(Guid softwareId, Guid ticketId)
        {
            return ExecuteActionAsync(userId => _service.GetAttachmentsAsync(softwareId, ticketId, userId));
        }

        [HttpPost]
        [Consumes("multipart/form-data")]
        [RequestSizeLimit(104_857_600)]
        [RequestFormLimits(MultipartBodyLengthLimit = 104_857_600)]
        [ProducesResponseType(typeof(List<AttachmentDto>), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public Task<IActionResult> UploadAttachmentsAsync(Guid softwareId, Guid ticketId, [FromForm] UploadAttachmentsDto dto)
        {
            var files = dto.Files.Count > 0 ? dto.Files : Request.Form.Files.ToList();
            return ExecuteActionAsync(
                userId => _service.UploadAttachmentsAsync(softwareId, ticketId, files, userId),
                StatusCodes.Status201Created);
        }

        [HttpGet("{attachmentId:guid}")]
        [ProducesResponseType(typeof(FileStreamResult), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DownloadAttachmentAsync(Guid softwareId, Guid ticketId, Guid attachmentId)
        {
            var userId = GetCurrentUserId();
            try
            {
                var result = await _service.DownloadAttachmentAsync(softwareId, ticketId, attachmentId, userId);
                if (result == null)
                {
                    return NotFound(new { Message = "Файл не найден." });
                }

                return File(result.Content, result.ContentType, result.FileName);
            }
            catch (UnauthorizedAccessException ex)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { Message = ex.Message });
            }
        }

        [HttpDelete("{attachmentId:guid}")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteAttachmentAsync(Guid softwareId, Guid ticketId, Guid attachmentId)
        {
            var userId = GetCurrentUserId();
            try
            {
                var deleted = await _service.DeleteAttachmentAsync(softwareId, ticketId, attachmentId, userId);
                if (!deleted)
                {
                    return NotFound(new { Message = "Вложение не найдено в указанном тикете." });
                }

                return Ok(new { Message = "Вложение успешно удалено." });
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
