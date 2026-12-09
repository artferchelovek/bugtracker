using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using server.DTOs;
using server.Services;

namespace server.Controllers
{
    [ApiController]
    [Authorize]
    [Route("api/github/repositories")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public class GitHubRepositoryController : ControllerBase
    {
        private readonly GitHubLinkService _service;
        private readonly GitHubProjectService _projects;
        private readonly GitHubLinkSettings? _settings;

        public GitHubRepositoryController(GitHubLinkService service, GitHubProjectService projects, IConfiguration configuration)
        {
            _service = service;
            _projects = projects;
            _settings = GitHubLinkSettings.FromConfiguration(configuration);
        }

        [Authorize(Roles = "Tester")]
        [HttpGet("{id:long}/project-preview")]
        [ServiceFilter(typeof(GitHubProjectAccessFilter))]
        [ProducesResponseType(typeof(GitHubProjectPreviewDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        public async Task<IActionResult> PreviewAsync(long id, CancellationToken ct)
        {
            if (!Guid.TryParse(User.FindFirst("sub")?.Value, out var userId))
            {
                return Unauthorized();
            }

            try
            {
                return Ok(await _projects.GetPreviewAsync(id, userId, ct));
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

        [HttpGet]
        [ProducesResponseType(typeof(List<GitHubRepositoryDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        [ProducesResponseType(StatusCodes.Status502BadGateway)]
        [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
        public async Task<IActionResult> GetRepositoriesAsync(CancellationToken ct)
        {
            if (!Guid.TryParse(User.FindFirst("sub")?.Value, out var userId))
            {
                return Unauthorized();
            }

            if (_settings == null)
            {
                return StatusCode(StatusCodes.Status503ServiceUnavailable, new { Code = "github_not_configured" });
            }

            try
            {
                var repositories = await _service.GetRepositoriesAsync(_settings, userId, ct);
                return repositories == null ? Conflict(new { Code = "github_relink_required" }) : Ok(repositories);
            }
            catch (HttpRequestException ex) when (ex.StatusCode == HttpStatusCode.Unauthorized)
            {
                return Conflict(new { Code = "github_relink_required" });
            }
            catch (Exception ex) when (!ct.IsCancellationRequested
                && ex is HttpRequestException or OperationCanceledException or JsonException)
            {
                return StatusCode(StatusCodes.Status502BadGateway, new { Code = "github_unavailable" });
            }
        }
    }
}
