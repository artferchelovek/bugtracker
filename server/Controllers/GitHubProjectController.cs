using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using server.DTOs;
using server.Services;

namespace server.Controllers
{
    [ApiController]
    [Authorize]
    [Route("api/software/{softwareId:guid}/github")]
    [ServiceFilter(typeof(GitHubProjectAccessFilter))]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public class GitHubProjectController : ControllerBase
    {
        private readonly GitHubProjectService _projects;

        public GitHubProjectController(GitHubProjectService projects)
        {
            _projects = projects;
        }

        [HttpPut("repository")]
        [Authorize(Roles = "Tester")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        public async Task<IActionResult> BindAsync(Guid softwareId, GitHubRepositorySelectionDto dto, CancellationToken ct)
        {
            try
            {
                await _projects.BindAsync(softwareId, dto.RepositoryId, GetUserId(), ct);
                return NoContent();
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { Message = ex.Message });
            }
            catch (UnauthorizedAccessException ex)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { Message = ex.Message });
            }
            catch (KeyNotFoundException ex)
            {
                return NotFound(new { Message = ex.Message });
            }
            catch (InvalidOperationException ex)
            {
                return Conflict(new { Message = ex.Message });
            }
        }

        [HttpGet("pull-requests")]
        [ServiceFilter(typeof(ProjectMembershipFilter), Order = -2100)]
        [Authorize(Roles = "Developer")]
        [ProducesResponseType(typeof(List<GitHubPullRequestDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        public async Task<IActionResult> GetPullRequestsAsync(Guid softwareId, [FromQuery, Range(1, int.MaxValue)] int page = 1,
            CancellationToken ct = default)
        {
            try
            {
                return Ok(await _projects.GetPullRequestsAsync(softwareId, GetUserId(), page, ct));
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { Message = ex.Message });
            }
            catch (UnauthorizedAccessException ex)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { Message = ex.Message });
            }
        }

        [HttpGet("my-pull-requests")]
        [ServiceFilter(typeof(ProjectMembershipFilter), Order = -2100)]
        [ProducesResponseType(typeof(List<AttachedGitHubPullRequestDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        public async Task<IActionResult> GetMyPullRequestsAsync(Guid softwareId, CancellationToken ct)
        {
            return Ok(await _projects.GetMyPullRequestsAsync(softwareId, GetUserId(), ct));
        }

        private Guid GetUserId() => Guid.Parse(User.FindFirst("sub")!.Value);
    }
}
