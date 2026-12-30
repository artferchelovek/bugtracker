using System.Collections.Concurrent;
using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using server.Data;
using server.DTOs;
using server.Models.Enums;

namespace server.Services
{
    public class GitHubProjectService
    {
        private const int MaxConcurrentRepositoryChecks = 4;
        private static readonly Regex PullPath = new(
            @"^/(?<owner>[a-zA-Z0-9-]+)/(?<repo>[a-zA-Z0-9_.-]+)/pull/(?<number>[0-9]+)/?$",
            RegexOptions.CultureInvariant | RegexOptions.NonBacktracking);
        private static readonly Regex CommitPath = new(
            @"^/(?<owner>[a-zA-Z0-9-]+)/(?<repo>[a-zA-Z0-9_.-]+)/commit/(?<sha>[a-fA-F0-9]{7,40})/?$",
            RegexOptions.CultureInvariant | RegexOptions.NonBacktracking);
        private readonly AppDbContext _db;
        private readonly GitHubLinkService _github;
        private readonly GitHubLinkSettings? _settings;
        private readonly ILogger<GitHubProjectService> _logger;
        private readonly Dictionary<(long RepositoryId, Guid UserId), GitHubRepositoryDto?> _access = new();

        public GitHubProjectService(AppDbContext db, GitHubLinkService github, IConfiguration configuration,
            ILogger<GitHubProjectService> logger)
        {
            _db = db;
            _github = github;
            _settings = GitHubLinkSettings.FromConfiguration(configuration);
            _logger = logger;
        }

        public Task<long?> GetRepositoryIdAsync(Guid softwareId, CancellationToken ct)
        {
            return _db.Softwares.Where(s => s.Id == softwareId)
                .Select(s => s.GitHubRepositoryId).SingleOrDefaultAsync(ct);
        }

        public async Task<GitHubRepositoryDto?> GetVisibleRepositoryAsync(long id, Guid userId, CancellationToken ct)
        {
            if (_access.TryGetValue((id, userId), out var cached))
            {
                return cached;
            }

            var token = await GetUserTokenAsync(userId, ct);
            var repository = await FindVisibleRepositoryAsync(id, token, ct);
            _access[(id, userId)] = repository;
            return repository;
        }

        public async Task<Dictionary<long, GitHubRepositoryDto>> GetVisibleRepositoriesAsync(
            IEnumerable<long> repositoryIds, Guid userId, CancellationToken ct, bool allowPartialResults = true)
        {
            var ids = repositoryIds.Distinct().ToArray();
            var visible = new Dictionary<long, GitHubRepositoryDto>();
            if (ids.Length == 0)
            {
                return visible;
            }

            string? token = null;
            try
            {
                token = await GetUserTokenAsync(userId, ct);
            }
            catch (Exception ex) when (allowPartialResults && IsGitHubFailure(ex, ct))
            {
                _logger.LogWarning("Не удалось получить пользовательский GitHub-токен при проверке списка проектов.");
            }

            var results = new ConcurrentDictionary<long, GitHubRepositoryDto>();
            await Parallel.ForEachAsync(ids, new ParallelOptions
            {
                MaxDegreeOfParallelism = MaxConcurrentRepositoryChecks,
                CancellationToken = ct
            }, async (id, cancellationToken) =>
            {
                try
                {
                    var repository = await FindVisibleRepositoryAsync(id, token, cancellationToken,
                        allowPartialResults);
                    if (repository != null)
                    {
                        results[id] = repository;
                    }
                }
                catch (Exception ex) when (allowPartialResults && IsGitHubFailure(ex, cancellationToken))
                {
                    _logger.LogWarning("Не удалось проверить доступ к GitHub-репозиторию {RepositoryId}.", id);
                }
            });

            return new Dictionary<long, GitHubRepositoryDto>(results);
        }

        private static bool IsGitHubFailure(Exception ex, CancellationToken ct) =>
            !ct.IsCancellationRequested && ex is HttpRequestException or JsonException or OperationCanceledException;

        private async Task<GitHubRepositoryDto?> FindVisibleRepositoryAsync(long id, string? token, CancellationToken ct,
            bool suppressForbidden = true)
        {
            var repository = token == null ? null : await TryGetAsync<GitHubRepositoryDto>($"/repositories/{id}", token, ct,
                suppressForbidden);
            if (repository?.Id != id)
            {
                repository = await TryGetAsync<GitHubRepositoryDto>($"/repositories/{id}", null, ct, suppressForbidden);
                if (repository?.Id != id || repository.Visibility != "public" || repository.IsPrivate)
                {
                    repository = null;
                }
            }

            return repository;
        }

        public async Task<GitHubRepositoryDto> GetSelectableRepositoryAsync(long id, Guid userId, CancellationToken ct)
        {
            if (id <= 0)
            {
                throw new ArgumentException("Укажи GitHub-репозиторий.");
            }

            var repositories = _settings == null ? null : await _github.GetRepositoriesAsync(_settings, userId, ct);
            return repositories?.SingleOrDefault(r => r.Id == id)
                ?? throw new UnauthorizedAccessException("Репозиторий недоступен. Проверь привязку профиля и установку GitHub App.");
        }

        public async Task<GitHubProjectPreviewDto> GetPreviewAsync(long repositoryId, Guid userId, CancellationToken ct)
        {
            var repository = await GetSelectableRepositoryAsync(repositoryId, userId, ct);
            var token = await GetUserTokenAsync(userId, ct);
            if (token == null)
            {
                throw new UnauthorizedAccessException("Подключи профиль GitHub повторно.");
            }

            var languages = await _github.GetAsync<Dictionary<string, long>>(
                $"/repos/{RepositoryPath(repository)}/languages", token, ct, new Dictionary<string, long>());
            var ordered = languages.OrderByDescending(item => item.Value).Select(item => item.Key);
            var stack = string.Join(", ", ordered);
            return new GitHubProjectPreviewDto(repository, stack.Length > 500 ? stack[..500] : stack);
        }

        public async Task<List<Guid>> GetContributorIdsAsync(GitHubRepositoryDto repository, Guid userId, CancellationToken ct)
        {
            var token = await GetUserTokenAsync(userId, ct);
            if (token == null)
            {
                throw new UnauthorizedAccessException("Подключи профиль GitHub повторно.");
            }

            var githubIds = new HashSet<long>();
            for (var page = 1; ; page++)
            {
                var contributors = await _github.GetAsync<List<GitHubPullRequestUserDto>>(
                    $"/repos/{RepositoryPath(repository)}/contributors?per_page=100&page={page}", token, ct,
                    new List<GitHubPullRequestUserDto>());
                githubIds.UnionWith(contributors.Where(c => c.Id > 0).Select(c => c.Id));
                if (contributors.Count < 100)
                {
                    break;
                }
            }

            var candidates = await _db.Users.Where(u => u.IsActive && u.Id != userId
                && (u.Role == UserRole.Tester || u.Role == UserRole.Developer)
                && u.GitHubUserId.HasValue && githubIds.Contains(u.GitHubUserId.Value))
                .Select(u => u.Id).ToListAsync(ct);
            if (!repository.IsPrivate && repository.Visibility == "public")
            {
                return candidates;
            }

            var allowed = new List<Guid>();
            foreach (var candidate in candidates)
            {
                var theirToken = await GetUserTokenAsync(candidate, ct);
                if (theirToken != null
                    && (await TryGetAsync<GitHubRepositoryDto>($"/repositories/{repository.Id}", theirToken, ct))?.Id == repository.Id)
                {
                    allowed.Add(candidate);
                }
            }

            return allowed;
        }

        public async Task BindAsync(Guid softwareId, long repositoryId, Guid userId, CancellationToken ct)
        {
            var software = await _db.Softwares.AsNoTracking().SingleOrDefaultAsync(s => s.Id == softwareId, ct)
                ?? throw new KeyNotFoundException("Программное обеспечение не найдено.");
            if (software.OwnerId != userId)
            {
                throw new UnauthorizedAccessException("Подключить репозиторий может только владелец проекта.");
            }

            if (software.GitHubRepositoryId != null && software.GitHubRepositoryId != repositoryId)
            {
                throw new InvalidOperationException("К проекту уже подключён другой репозиторий.");
            }

            await GetSelectableRepositoryAsync(repositoryId, userId, ct);
            var updated = await _db.Softwares.Where(s => s.Id == softwareId && s.OwnerId == userId
                && (s.GitHubRepositoryId == null || s.GitHubRepositoryId == repositoryId))
                .ExecuteUpdateAsync(setters => setters.SetProperty(s => s.GitHubRepositoryId, (long?)repositoryId), ct);
            if (updated != 1)
            {
                throw new InvalidOperationException("Проект изменился. Обнови данные и повтори запрос.");
            }
        }

        public async Task<List<GitHubPullRequestDto>> GetPullRequestsAsync(Guid softwareId, Guid userId, int page, CancellationToken ct)
        {
            var id = await GetRepositoryIdAsync(softwareId, ct);
            if (id == null)
            {
                throw new ArgumentException("К проекту не подключён GitHub-репозиторий.");
            }

            var repo = await GetVisibleRepositoryAsync(id.Value, userId, ct)
                ?? throw new UnauthorizedAccessException("Нет доступа к GitHub-репозиторию.");
            var token = await GetUserTokenAsync(userId, ct);
            var path = $"/repos/{RepositoryPath(repo)}/pulls?state=all&per_page=30&page={page}";
            var pulls = await TryGetPullDataAsync<List<GitHubPullRequestDto>>(path, token, IsPublic(repo), ct);
            if (pulls == null)
            {
                throw new UnauthorizedAccessException("GitHub не разрешил чтение PR. Проверь доступ и разрешения приложения.");
            }

            return pulls.Where(pr => pr.Base?.Repo?.Id == id)
                .Select(pr => pr with { Base = null }).ToList();
        }

        public async Task<(string Url, long? AuthorId)> ResolveFixAsync(
            Guid softwareId, Guid userId, string url, int? number, CancellationToken ct)
        {
            var repositoryId = await GetRepositoryIdAsync(softwareId, ct);
            var match = ParsePullUrl(url);
            if (number.HasValue && (url.Length != 0 || number <= 0))
            {
                throw new ArgumentException("Укажи ссылку или выбери один PR.");
            }

            if (number.HasValue && !repositoryId.HasValue)
            {
                throw new ArgumentException("Без привязки репозитория нужна ссылка на PR.");
            }

            if (match == null && !number.HasValue)
            {
                if (repositoryId is long linkedId)
                {
                    var commit = ParseGitHubUrl(url, CommitPath)
                        ?? throw new ArgumentException("Для этого проекта укажи ссылку на GitHub PR или коммит.");
                    var linkedRepo = await GetVisibleRepositoryAsync(linkedId, userId, ct)
                        ?? throw new UnauthorizedAccessException("Нет доступа к GitHub-репозиторию.");
                    if (!MatchesRepository(commit, linkedRepo))
                    {
                        throw new ArgumentException("Коммит должен относиться к репозиторию текущего проекта.");
                    }

                    return ($"https://github.com/{RepositoryPath(linkedRepo)}/commit/{commit.Groups["sha"].Value}", null);
                }

                if (url.Length == 0 || IsMalformedGitHubPullUrl(url))
                {
                    throw new ArgumentException("Укажи корректную ссылку на PR или коммит.");
                }
                return (url, null);
            }

            if (match != null)
            {
                if (!int.TryParse(match.Groups["number"].Value, out var fromUrl) || fromUrl <= 0)
                {
                    throw new ArgumentException("Указан некорректный номер PR.");
                }
                number = fromUrl;
            }

            var token = await GetUserTokenAsync(userId, ct);
            if (repositoryId == null)
            {
                var path = $"{match!.Groups["owner"].Value}/{match.Groups["repo"].Value}";
                try
                {
                    var pull = await TryGetPullDataAsync<GitHubPullRequestDto>($"/repos/{path}/pulls/{number}", token, true, ct);
                    return (url, pull?.User?.Id);
                }
                catch (Exception ex) when (!ct.IsCancellationRequested
                    && ex is HttpRequestException or JsonException or OperationCanceledException)
                {
                    return (url, null);
                }
            }

            var repo = await GetVisibleRepositoryAsync(repositoryId.Value, userId, ct)
                ?? throw new UnauthorizedAccessException("Нет доступа к GitHub-репозиторию.");
            if (match != null && !MatchesRepository(match, repo))
            {
                throw new ArgumentException("PR должен относиться к репозиторию текущего проекта.");
            }

            var linkedPull = await TryGetPullDataAsync<GitHubPullRequestDto>(
                $"/repos/{RepositoryPath(repo)}/pulls/{number}", token, IsPublic(repo), ct);
            if (linkedPull?.Base?.Repo?.Id != repositoryId)
            {
                throw new ArgumentException("PR не найден в репозитории текущего проекта.");
            }

            return (linkedPull.HtmlUrl, linkedPull.User?.Id);
        }

        public async Task<List<AttachedGitHubPullRequestDto>> GetMyPullRequestsAsync(
            Guid softwareId, Guid userId, CancellationToken ct)
        {
            var githubId = await _db.Users.Where(u => u.Id == userId && u.IsActive)
                .Select(u => u.GitHubUserId).SingleOrDefaultAsync(ct);
            if (githubId == null)
            {
                return new List<AttachedGitHubPullRequestDto>();
            }

            var matches = await _db.Fixes.Where(f => f.GitHubPullRequestAuthorId == githubId
                    && f.Ticket!.SoftwareId == softwareId)
                .OrderByDescending(f => f.SubmittedAt)
                .Select(f => new AttachedGitHubPullRequestDto(f.TicketId, f.Id, f.MrCommitUrl))
                .ToListAsync(ct);

            var legacy = await _db.Fixes.Where(f => f.GitHubPullRequestAuthorId == null && f.Ticket!.SoftwareId == softwareId)
                .OrderByDescending(f => f.SubmittedAt)
                .Select(f => new AttachedGitHubPullRequestDto(f.TicketId, f.Id, f.MrCommitUrl))
                .ToListAsync(ct);
            var token = await GetUserTokenAsync(userId, ct);
            foreach (var fix in legacy.DistinctBy(f => f.Url, StringComparer.OrdinalIgnoreCase))
            {
                var match = ParsePullUrl(fix.Url);
                if (match == null || !int.TryParse(match.Groups["number"].Value, out var number) || number <= 0)
                {
                    continue;
                }

                var path = $"{match.Groups["owner"].Value}/{match.Groups["repo"].Value}";
                var pull = await TryGetPullDataAsync<GitHubPullRequestDto>($"/repos/{path}/pulls/{number}", token, true, ct);
                if (pull?.User?.Id == githubId)
                {
                    matches.Add(fix with { Url = pull.HtmlUrl });
                }
            }

            return matches.DistinctBy(f => f.Url, StringComparer.OrdinalIgnoreCase).ToList();
        }

        private Task<string?> GetUserTokenAsync(Guid id, CancellationToken ct)
        {
            return _settings == null ? Task.FromResult<string?>(null) : _github.GetAccessTokenAsync(_settings, id, ct);
        }

        private async Task<T?> TryGetAsync<T>(string path, string? token, CancellationToken ct,
            bool suppressForbidden = true) where T : class
        {
            try
            {
                return await _github.GetAsync<T>(path, token, ct);
            }
            catch (HttpRequestException ex) when (ex.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.Unauthorized
                || (suppressForbidden && ex.StatusCode == HttpStatusCode.Forbidden))
            {
                return null;
            }
        }

        private async Task<T?> TryGetPullDataAsync<T>(string path, string? token, bool allowPublicAccess, CancellationToken ct)
            where T : class
        {
            var result = token == null ? null : await TryGetAsync<T>(path, token, ct);
            return result == null && allowPublicAccess ? await TryGetAsync<T>(path, null, ct) : result;
        }

        private static bool IsPublic(GitHubRepositoryDto repository) =>
            repository.Visibility == "public" && !repository.IsPrivate;

        private static string RepositoryPath(GitHubRepositoryDto repository)
        {
            return string.Join('/', repository.FullName.Split('/').Select(Uri.EscapeDataString));
        }

        private static bool MatchesRepository(Match match, GitHubRepositoryDto repository)
        {
            return string.Equals($"{match.Groups["owner"].Value}/{match.Groups["repo"].Value}",
                repository.FullName, StringComparison.OrdinalIgnoreCase);
        }

        private static Match? ParsePullUrl(string url) => ParseGitHubUrl(url, PullPath);

        private static Match? ParseGitHubUrl(string url, Regex path)
        {
            if (!Uri.TryCreate(url, UriKind.Absolute, out var uri)
                || uri.Scheme != Uri.UriSchemeHttps || !uri.IsDefaultPort || uri.UserInfo.Length != 0
                || !string.Equals(uri.Host, "github.com", StringComparison.OrdinalIgnoreCase))
            {
                return null;
            }

            var match = path.Match(uri.AbsolutePath);
            return match.Success ? match : null;
        }

        private static bool IsMalformedGitHubPullUrl(string url)
        {
            return Uri.TryCreate(url, UriKind.Absolute, out var uri)
                && string.Equals(uri.Host, "github.com", StringComparison.OrdinalIgnoreCase)
                && uri.AbsolutePath.Contains("/pull/", StringComparison.OrdinalIgnoreCase);
        }
    }
}
