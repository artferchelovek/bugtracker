using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using server.Services;

namespace server.Controllers
{
    [AttributeUsage(AttributeTargets.Method)]
    public sealed class SkipGitHubProjectAccessAttribute : Attribute
    {
    }

    public class GitHubProjectAccessFilter : IAsyncActionFilter
    {
        private readonly GitHubProjectService _projects;

        public GitHubProjectAccessFilter(GitHubProjectService projects)
        {
            _projects = projects;
        }

        public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
        {
            var ct = context.HttpContext.RequestAborted;
            try
            {
                var routeKey = context.Controller is SoftwareController ? "id" : "softwareId";
                var requiresGitHubAccess = !context.ActionDescriptor.EndpointMetadata.OfType<SkipGitHubProjectAccessAttribute>().Any();
                if (requiresGitHubAccess && Guid.TryParse(context.RouteData.Values[routeKey]?.ToString(), out var softwareId))
                {
                    if (!Guid.TryParse(context.HttpContext.User.FindFirst("sub")?.Value, out var userId))
                    {
                        context.Result = new UnauthorizedResult();
                        return;
                    }

                    var repositoryId = await _projects.GetRepositoryIdAsync(softwareId, ct);
                    if (repositoryId.HasValue)
                    {
                        context.HttpContext.Response.Headers.CacheControl = "private, no-store";
                    }
                    if (repositoryId.HasValue && await _projects.GetVisibleRepositoryAsync(repositoryId.Value, userId, ct) == null)
                    {
                        context.Result = new ObjectResult(new { Code = "github_repository_access_required" })
                        {
                            StatusCode = StatusCodes.Status403Forbidden
                        };
                        return;
                    }
                }

                if (context.Controller is SoftwareController)
                {
                    context.HttpContext.Response.Headers.CacheControl = "private, no-store";
                }

                var executed = await next();
                if (!executed.ExceptionHandled && executed.Exception is UnauthorizedAccessException)
                {
                    executed.ExceptionHandled = true;
                    executed.Result = new ObjectResult(new { Code = "github_repository_access_required" })
                    {
                        StatusCode = StatusCodes.Status403Forbidden
                    };
                }
                else if (!executed.ExceptionHandled && IsGitHubFailure(executed.Exception, ct))
                {
                    executed.ExceptionHandled = true;
                    executed.Result = Unavailable();
                }
            }
            catch (Exception ex) when (IsGitHubFailure(ex, ct))
            {
                context.Result = Unavailable();
            }
        }

        private static bool IsGitHubFailure(Exception? ex, CancellationToken ct)
        {
            return !ct.IsCancellationRequested && ex is HttpRequestException or JsonException or OperationCanceledException;
        }

        private static ObjectResult Unavailable()
        {
            return new ObjectResult(new { Code = "github_unavailable" }) { StatusCode = StatusCodes.Status502BadGateway };
        }
    }
}
