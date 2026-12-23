using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using server.DTOs;
using server.Services;

namespace server.Controllers
{
    [ApiController]
    [Authorize(Roles = "Tester,Developer")]
    [Route("api/notifications")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public class NotificationsController(TicketNotificationService notifications) : ControllerBase
    {
        [HttpGet]
        public async Task<ActionResult<TicketNotificationInboxDto>> GetAsync(
            [FromQuery, Range(0, int.MaxValue)] int offset = 0,
            [FromQuery, Range(1, 100)] int limit = 20, CancellationToken ct = default)
        {
            if (!Guid.TryParse(User.FindFirst("sub")?.Value, out var userId))
                return Unauthorized();

            return Ok(await notifications.GetInboxAsync(userId, offset, limit, ct));
        }

        [HttpPut("{id:guid}/read")]
        public async Task<IActionResult> MarkReadAsync(Guid id, CancellationToken ct)
        {
            if (!Guid.TryParse(User.FindFirst("sub")?.Value, out var userId))
                return Unauthorized();

            return await notifications.MarkReadAsync(userId, id, ct) ? NoContent() : NotFound();
        }
    }
}
