using server.Models.Enums;
using System.Text;
using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Scalar.AspNetCore;
using server.Data;
using server.Controllers;
using server.Models;
using server.Repositories;
using server.Services;

var builder = WebApplication.CreateBuilder(args);
var gitHubLinkSettings = GitHubLinkSettings.FromConfiguration(builder.Configuration);
var dataProtection = builder.Services.AddDataProtection().SetApplicationName("BugTracker");
var keyPath = builder.Configuration["GITHUB_DATA_PROTECTION_KEYS_PATH"];
if (!string.IsNullOrWhiteSpace(keyPath))
{
    dataProtection.PersistKeysToFileSystem(new DirectoryInfo(keyPath));
}

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyHeader()
              .AllowAnyMethod();
    });
    options.AddPolicy("github-link", policy =>
    {
        if (gitHubLinkSettings != null)
        {
            policy.WithOrigins(gitHubLinkSettings.FrontendUri.GetLeftPart(UriPartial.Authority))
                .WithMethods("POST")
                .AllowAnyHeader()
                .AllowCredentials();
        }
    });
});

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower;
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
});

builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower;
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
    });

var secretKey = builder.Configuration["Jwt:SecretKey"]
    ?? builder.Configuration["Jwt:Key"]
    ?? throw new InvalidOperationException("JWT SecretKey is not configured.");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false;
        options.Events = new JwtBearerEvents
        {
            OnTokenValidated = async context =>
            {
                var stamp = context.Principal?.FindFirst("session_stamp")?.Value;
                if (stamp == null || !Guid.TryParse(context.Principal?.FindFirst("sub")?.Value, out var id))
                {
                    context.Fail("Session expired.");
                    return;
                }

                var db = context.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
                var user = await db.Users.AsNoTracking().SingleOrDefaultAsync(
                    u => u.Id == id && u.IsActive, context.HttpContext.RequestAborted);
                if (user == null || stamp != AuthService.GetSessionStamp(user)
                    || context.Principal?.FindFirst("role")?.Value != user.Role.ToString())
                {
                    context.Fail("Session expired.");
                }
            }
        };
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = false,
            ValidateAudience = false,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secretKey)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero,
            RoleClaimType = "role",
            NameClaimType = "sub"
        };
    });

builder.Services.AddAuthorization();
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    var proxies = (builder.Configuration["TRUSTED_FORWARD_PROXIES"] ?? string.Empty)
        .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
        .Select(IPAddress.Parse).Distinct().ToArray();
    if (proxies.Length > 0)
    {
        options.ForwardedHeaders = ForwardedHeaders.XForwardedFor;
        options.KnownIPNetworks.Clear();
        options.KnownProxies.Clear();
        foreach (var proxy in proxies)
        {
            options.KnownProxies.Add(proxy);
        }
        options.ForwardLimit = proxies.Length;
    }
});
builder.Services.AddSingleton<LoginAttemptLimiter>();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("login-ip", context => RateLimitPartition.GetSlidingWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new SlidingWindowRateLimiterOptions
        {
            PermitLimit = 20,
            Window = TimeSpan.FromMinutes(1),
            SegmentsPerWindow = 6
        }));
    options.OnRejected = async (rejection, ct) =>
    {
        if (rejection.HttpContext.GetEndpoint()?.Metadata.GetMetadata<EnableRateLimitingAttribute>()?.PolicyName == "login-ip")
        {
            rejection.HttpContext.Response.Headers.RetryAfter = rejection.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter)
                ? Math.Ceiling(retryAfter.TotalSeconds).ToString(System.Globalization.CultureInfo.InvariantCulture)
                : "60";
            await rejection.HttpContext.Response.WriteAsJsonAsync(new { Code = "login_rate_limited" }, ct);
        }
    };
    options.AddPolicy("email-auth", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 20,
            Window = TimeSpan.FromMinutes(1)
        }));
});

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection")));

builder.Services.AddScoped<IAdminRepository, AdminRepository>();
builder.Services.AddScoped<IAdminService, AdminService>();
builder.Services.AddScoped<IAuthRepository, AuthRepository>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<GitHubProjectService>();
builder.Services.AddScoped<GitHubProjectAccessFilter>();
builder.Services.AddHttpClient<GitHubLinkService>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(15);
    client.DefaultRequestHeaders.UserAgent.ParseAdd("BugTracker");
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler
{
    AllowAutoRedirect = false,
    UseCookies = false
});
builder.Services.AddScoped<IEmailService, SmtpEmailService>();
builder.Services.AddScoped<EmailAccountService>();
builder.Services.AddSingleton<PasswordResetQueue>();
builder.Services.AddHostedService<PasswordResetQueue>(services => services.GetRequiredService<PasswordResetQueue>());
builder.Services.AddScoped<ISoftwareRepository, SoftwareRepository>();
builder.Services.AddScoped<ISoftwareService, SoftwareService>();
builder.Services.AddScoped<ITicketRepository, TicketRepository>();
builder.Services.AddScoped<ITicketService, TicketService>();
builder.Services.AddScoped<ICommentRepository, CommentRepository>();
builder.Services.AddScoped<ICommentService, CommentService>();
builder.Services.AddSingleton<IAttachmentStorage, LocalAttachmentStorage>();
builder.Services.AddScoped<IAttachmentRepository, AttachmentRepository>();
builder.Services.AddScoped<IAttachmentService, AttachmentService>();

builder.Services.AddOpenApi(options =>
{
    options.AddDocumentTransformer((document, _, _) =>
    {
        var publicServerUrl = builder.Configuration["ApiDocs:PublicServerUrl"];
        if (!string.IsNullOrWhiteSpace(publicServerUrl))
        {
            foreach (var server in document.Servers ?? [])
            {
                server.Url = publicServerUrl.TrimEnd('/') + "/";
            }
        }

        return Task.CompletedTask;
    });
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    try
    {
        db.Database.Migrate();

        var admin = db.Users.Where(u => u.Role == UserRole.Admin).OrderBy(a => a.Id).FirstOrDefault();
        if (admin == null)
        {
            var adminLogin = app.Configuration["AdminSeed:Login"]
                ?? throw new InvalidOperationException("AdminSeed:Login is not configured.");
            var adminEmail = app.Configuration["AdminSeed:Email"]
                ?? throw new InvalidOperationException("AdminSeed:Email is not configured.");
            var adminPassword = app.Configuration["AdminSeed:Password"]
                ?? throw new InvalidOperationException("AdminSeed:Password is not configured.");

            admin = new User
            {
                Id = Guid.NewGuid(),
                Login = adminLogin,
                FullName = "Administrator",
                Position = "System Administrator",
                Role = UserRole.Admin,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(adminPassword),
                Email = adminEmail
            };
            db.Users.Add(admin);
            db.SaveChanges();
        }
    }
    catch (Exception ex)
    {
        var logger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
        logger.LogError(ex, "Database initialization or seeding failed.");
        throw;
    }
}

if (app.Environment.IsDevelopment() || app.Configuration.GetValue<bool>("ApiDocs:Enabled"))
{
    app.MapOpenApi("/api/openapi/{documentName}.json");
    app.MapScalarApiReference("/api/scalar", options =>
        options.WithOpenApiRoutePattern("/api/openapi/{documentName}.json"));
}

app.UseForwardedHeaders();
app.UseHttpsRedirection();

app.UseCors();

app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();
