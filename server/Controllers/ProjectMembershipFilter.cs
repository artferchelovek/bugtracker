using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;
using server.Data;

namespace server.Controllers
{
    public class ProjectMembershipFilter : IAsyncActionFilter
    {
        private readonly AppDbContext _db;

        public ProjectMembershipFilter(AppDbContext db)
        {
            _db = db;
        }

        public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
        {
            if (!Guid.TryParse(context.HttpContext.User.FindFirst("sub")?.Value, out var userId))
            {
                context.Result = new UnauthorizedResult();
                return;
            }

            if (!Guid.TryParse(context.RouteData.Values["softwareId"]?.ToString(), out var softwareId))
            {
                context.Result = new NotFoundResult();
                return;
            }

            context.HttpContext.Response.Headers.CacheControl = "private, no-store";
            var membership = await _db.Softwares
                .Where(s => s.Id == softwareId)
                .Select(s => (bool?)(s.OwnerId == userId || s.Members.Any(m => m.Id == userId)))
                .SingleOrDefaultAsync(context.HttpContext.RequestAborted);

            if (membership == null)
            {
                context.Result = new NotFoundObjectResult(new { Message = "Программное обеспечение не найдено." });
                return;
            }

            if (!membership.Value)
            {
                context.Result = new ObjectResult(new { Code = "project_membership_required" })
                {
                    StatusCode = StatusCodes.Status403Forbidden
                };
                return;
            }

            await next();
        }
    }
}
