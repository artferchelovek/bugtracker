using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Cors;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.WebUtilities;
using server.Services;

namespace server.Controllers
{
    [ApiController]
    [Authorize]
    [Route("api/auth/github")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public class GitHubLinkController : ControllerBase
    {
        private const string BrowserCookie = "bugtracker_github_link";
        private readonly GitHubLinkService _service;
        private readonly GitHubLinkSettings? _settings;

        public GitHubLinkController(GitHubLinkService service, IConfiguration configuration)
        {
            _service = service;
            _settings = GitHubLinkSettings.FromConfiguration(configuration);
        }

        [HttpPost("link")]
        [EnableCors("github-link")]
        [ProducesResponseType(typeof(GitHubAuthorizationDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
        public async Task<IActionResult> StartAsync(CancellationToken ct)
        {
            if (_settings == null)
            {
                return StatusCode(StatusCodes.Status503ServiceUnavailable, new { Code = "github_not_configured" });
            }

            var sessionStamp = User.FindFirst("session_stamp")?.Value;
            if (sessionStamp == null || !Guid.TryParse(User.FindFirst("sub")?.Value, out var userId))
            {
                return Unauthorized();
            }

            var (url, browserToken) = await _service.StartAsync(_settings, userId, sessionStamp, ct);
            Response.Cookies.Append(BrowserCookie, browserToken, CookieSettings(_settings.RedirectUri));
            return Ok(new GitHubAuthorizationDto(url));
        }

        [AllowAnonymous]
        [HttpGet("callback")]
        [ProducesResponseType(StatusCodes.Status302Found)]
        [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
        public async Task<IActionResult> CallbackAsync(
            [FromQuery] string? state, [FromQuery] string? code, [FromQuery] string? error, CancellationToken ct)
        {
            if (_settings == null)
            {
                return StatusCode(StatusCodes.Status503ServiceUnavailable, new { Code = "github_not_configured" });
            }

            Response.Headers["Referrer-Policy"] = "no-referrer";
            var result = await _service.CompleteAsync(
                _settings, state, Request.Cookies[BrowserCookie], code, !string.IsNullOrEmpty(error), ct);
            if (result != "invalid_state")
            {
                Response.Cookies.Delete(BrowserCookie, CookieSettings(_settings.RedirectUri));
            }

            return Redirect(QueryHelpers.AddQueryString(_settings.FrontendUri.AbsoluteUri, "github_link", result));
        }

        [HttpDelete("link")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        public async Task<IActionResult> UnlinkAsync(CancellationToken ct)
        {
            if (!Guid.TryParse(User.FindFirst("sub")?.Value, out var userId))
            {
                return Unauthorized();
            }

            await _service.UnlinkAsync(userId, ct);
            return NoContent();
        }

        private static CookieOptions CookieSettings(Uri redirectUri)
        {
            return new CookieOptions
            {
                HttpOnly = true,
                Secure = redirectUri.Scheme == Uri.UriSchemeHttps,
                SameSite = SameSiteMode.Lax,
                Path = GitHubLinkSettings.CallbackPath,
                MaxAge = GitHubLinkService.RequestLifetime
            };
        }

        public record GitHubAuthorizationDto(string AuthorizationUrl);
    }
}
