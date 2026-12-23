using Microsoft.EntityFrameworkCore;
using Npgsql;
using server.Data;
using server.Models.Enums;
using server.DTOs;
using server.Models;
using server.Repositories;
using Environment = server.Models.Environment;

namespace server.Services
{
    public class SoftwareService : ISoftwareService
    {
        private readonly ISoftwareRepository _repository;
        private readonly IAttachmentStorage _attachmentStorage;
        private readonly ILogger<SoftwareService> _logger;
        private readonly GitHubProjectService _github;
        private readonly AppDbContext _db;

        public SoftwareService(ISoftwareRepository repository, IAttachmentStorage attachmentStorage,
            ILogger<SoftwareService> logger, GitHubProjectService github, AppDbContext db)
        {
            _repository = repository;
            _attachmentStorage = attachmentStorage;
            _logger = logger;
            _github = github;
            _db = db;
        }

        public async Task DeleteProjectItemAsync(Guid softwareId, string section, Guid itemId, Guid currentUserId)
        {
            var software = await ValidateOwnerAccessAsync(softwareId, currentUserId);
            var tickets = _db.Tickets.Where(t => t.SoftwareId == softwareId);
            await using var transaction = await _db.Database.BeginTransactionAsync();

            switch (section)
            {
                case "developers":
                    var developer = software.Members.SingleOrDefault(u => u.Id == itemId && u.Role == UserRole.Developer)
                        ?? throw new KeyNotFoundException("Разработчик не найден в проекте.");
                    await EnsureDevelopersHaveNoActiveTicketsAsync(softwareId, [itemId]);
                    software.Members.Remove(developer);
                    break;
                case "components":
                    var component = software.Components.SingleOrDefault(c => c.Id == itemId)
                        ?? throw new KeyNotFoundException("Компонент не найден в проекте.");
                    if (await tickets.AnyAsync(t => t.ComponentId == itemId))
                        throw new InvalidOperationException("Компонент используется в тикетах.");
                    _db.Components.Remove(component);
                    break;
                case "environments":
                    var environment = software.Environments.SingleOrDefault(e => e.Id == itemId)
                        ?? throw new KeyNotFoundException("Окружение не найдено в проекте.");
                    if (await tickets.AnyAsync(t => t.EnvironmentId == itemId)
                        || await _db.Fixes.AnyAsync(f => f.VerifiedOnEnvId == itemId))
                        throw new InvalidOperationException("Окружение используется в тикетах или исправлениях.");
                    _db.Environments.Remove(environment);
                    break;
                case "releases":
                    var releases = await _db.Releases.FromSqlInterpolated(
                        $"SELECT * FROM \"Releases\" WHERE \"Id\" = {itemId} AND \"SoftwareId\" = {softwareId} FOR UPDATE")
                        .ToListAsync();
                    var release = releases.SingleOrDefault()
                        ?? throw new KeyNotFoundException("Релиз не найден в проекте.");
                    if (await tickets.AnyAsync(t => t.FoundInReleaseId == itemId || t.FixedInReleaseId == itemId))
                        throw new InvalidOperationException("Релиз используется в тикетах.");
                    _db.Releases.Remove(release);
                    break;
                default:
                    throw new KeyNotFoundException("Раздел проекта не найден.");
            }

            try
            {
                await _repository.SaveChangesAsync();
                await transaction.CommitAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                throw new InvalidOperationException("Данные проекта изменились. Обновите страницу.");
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException
                { SqlState: PostgresErrorCodes.ForeignKeyViolation })
            {
                throw new InvalidOperationException("Этот элемент используется в тикетах или исправлениях.", ex);
            }
        }

        private async Task EnsureDevelopersHaveNoActiveTicketsAsync(Guid softwareId, Guid[] developerIds)
        {
            if (developerIds.Length > 0 && await _db.Tickets.AnyAsync(t => t.SoftwareId == softwareId
                && t.AssigneeId.HasValue && developerIds.Contains(t.AssigneeId.Value)
                && t.Status != TicketStatus.CLOSED && t.Status != TicketStatus.REJECTED))
            {
                throw new InvalidOperationException("Сначала переназначьте активные тикеты разработчика.");
            }
        }

        public async Task DeleteSoftwareAsync(Guid softwareId, Guid currentUserId)
        {
            await ValidateOwnerAccessAsync(softwareId, currentUserId, includeDetails: false);
            if (!await _repository.DeleteAsync(softwareId))
            {
                throw new KeyNotFoundException("Программное обеспечение не найдено.");
            }

            try
            {
                _attachmentStorage.DeleteSoftwareFolder(softwareId);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                _logger.LogWarning(ex, "Failed to delete attachment folder for software {SoftwareId}.", softwareId);
            }
        }

        public async Task<SoftwareDto> CreateSoftwareAsync(CreateSoftwareDto dto, Guid currentUserId, CancellationToken ct = default)
        {
            var creator = await _repository.GetUserByIdAsync(currentUserId);
            if (creator == null || !creator.IsActive)
            {
                throw new UnauthorizedAccessException("Пользователь не найден или деактивирован.");
            }

            if (creator.Role != UserRole.Tester)
            {
                throw new UnauthorizedAccessException("Только тестировщик может создавать программное обеспечение.");
            }

            var preview = dto.GitHubRepositoryId is long repositoryId
                ? await _github.GetPreviewAsync(repositoryId, currentUserId, ct)
                : null;
            var name = string.IsNullOrWhiteSpace(dto.Name) ? preview?.Repository.Name : dto.Name;
            if (string.IsNullOrWhiteSpace(name))
            {
                throw new ArgumentException("Название программного обеспечения обязательно.");
            }

            var trimmedName = name.Trim();
            if (trimmedName.Length > 200)
            {
                throw new ArgumentException("Название не может превышать 200 символов.");
            }

            if (await _repository.NameExistsAsync(trimmedName))
            {
                throw new InvalidOperationException("Программное обеспечение с таким названием уже существует.");
            }

            var software = new Software
            {
                Id = Guid.NewGuid(),
                Name = trimmedName,
                ContactEmail = dto.ContactEmail?.Trim() ?? string.Empty,
                TechStack = dto.TechStack?.Trim() ?? preview?.TechStack ?? string.Empty,
                GitHubRepositoryId = preview?.Repository.Id,
                OwnerId = currentUserId,
                Owner = creator
            };

            software.Members.Add(creator);

            if (dto.DeveloperIds != null && dto.DeveloperIds.Count > 0)
            {
                var distinctDevIds = dto.DeveloperIds.Distinct().ToList();
                var developers = await _repository.GetDevelopersByIdsAsync(distinctDevIds);
                if (developers.Count != distinctDevIds.Count)
                {
                    throw new ArgumentException("Один или несколько указанных разработчиков не найдены или деактивированы.");
                }

                foreach (var dev in developers)
                {
                    if (!software.Members.Any(m => m.Id == dev.Id))
                    {
                        software.Members.Add(dev);
                    }
                }
            }

            if (preview != null)
            {
                var ids = await _github.GetContributorIdsAsync(preview.Repository, currentUserId, ct);
                var contributors = await _repository.GetActiveTeamMembersByIdsAsync(ids);
                foreach (var contributor in contributors)
                {
                    if (!software.Members.Any(m => m.Id == contributor.Id))
                    {
                        software.Members.Add(contributor);
                    }
                }
            }

            var components = Normalize(dto.Components, 100, "Компоненты");
            foreach (var compName in components)
            {
                software.Components.Add(new Component
                {
                    Id = Guid.NewGuid(),
                    SoftwareId = software.Id,
                    Name = compName
                });
            }

            var releases = Normalize(dto.Releases, 100, "Релизы");
            foreach (var relTag in releases)
            {
                software.Releases.Add(new Release
                {
                    Id = Guid.NewGuid(),
                    SoftwareId = software.Id,
                    VersionTag = relTag,
                    IsReleased = false
                });
            }

            var environments = Normalize(dto.Environments, 100, "Окружения");
            foreach (var envName in environments)
            {
                software.Environments.Add(new Environment
                {
                    Id = Guid.NewGuid(),
                    SoftwareId = software.Id,
                    Name = envName
                });
            }

            _repository.Add(software);
            await _repository.SaveChangesAsync();

            return new SoftwareDto
            {
                Id = software.Id,
                Name = software.Name,
                ContactEmail = software.ContactEmail,
                TechStack = software.TechStack,
                OwnerId = software.OwnerId,
                OwnerName = creator.FullName,
                OwnerLogin = creator.Login,
                CanDelete = true,
                GitHubRepository = preview?.Repository,
                IsInMyList = true,
                ComponentsCount = software.Components.Count,
                ReleasesCount = software.Releases.Count,
                EnvironmentsCount = software.Environments.Count,
                OpenTicketsCount = 0
            };
        }

        public async Task<List<SoftwareDto>> GetSoftwaresAsync(
            bool myOnly, Guid currentUserId, string? search = null, CancellationToken ct = default)
        {
            var softwares = await _repository.GetSoftwaresAsync(myOnly, currentUserId, search);
            var visible = await _github.GetVisibleRepositoriesAsync(
                softwares.Where(s => s.GitHubRepositoryId.HasValue).Select(s => s.GitHubRepositoryId!.Value), currentUserId, ct);
            for (var index = 0; index < softwares.Count; index++)
            {
                var software = softwares[index];
                if (software.GitHubRepositoryId is not long repositoryId)
                {
                    continue;
                }

                if (visible.TryGetValue(repositoryId, out var repository))
                {
                    software.GitHubRepository = repository;
                }
                else
                {
                    softwares[index] = new SoftwareDto
                    {
                        Id = software.Id,
                        Name = software.Name,
                        CanAccess = false,
                        CanDelete = software.CanDelete
                    };
                }
            }
            return string.IsNullOrWhiteSpace(search) ? softwares : softwares
                .Where(s => s.CanAccess || s.Name.Contains(search.Trim(), StringComparison.OrdinalIgnoreCase)).ToList();
        }

        public async Task<List<UserDto>> GetActiveDevelopersAsync(Guid currentUserId, CancellationToken ct = default)
        {
            var developers = await _repository.GetActiveDevelopersAsync();
            var linkedProjects = await _repository.GetLinkedRepositoryIdsAsync(ct);
            var visible = await _github.GetVisibleRepositoriesAsync(linkedProjects.Values, currentUserId, ct);
            var allowed = linkedProjects.Where(project => visible.ContainsKey(project.Value)).Select(project => project.Key).ToArray();

            var counts = await _repository.GetActiveTicketCountsAsync(accessibleLinkedProjects: allowed);
            return developers
                .Select(d => ToUserDto(d, counts.GetValueOrDefault(d.Id, 0)))
                .ToList();
        }

        public async Task<SoftwareDetailsDto?> GetSoftwareByIdAsync(Guid softwareId, Guid currentUserId, CancellationToken ct = default)
        {
            var software = await _repository.GetByIdWithDetailsAsync(softwareId);
            if (software == null)
            {
                return null;
            }

            var openTicketsCount = await _repository.GetOpenTicketsCountAsync(softwareId);
            var counts = await _repository.GetActiveTicketCountsAsync(softwareId);
            var githubRepository = software.GitHubRepositoryId is long repositoryId
                ? await _github.GetVisibleRepositoryAsync(repositoryId, currentUserId, ct)
                    ?? throw new UnauthorizedAccessException("Нет доступа к GitHub-репозиторию.")
                : null;

            return new SoftwareDetailsDto
            {
                Id = software.Id,
                Name = software.Name,
                ContactEmail = software.ContactEmail,
                TechStack = software.TechStack,
                GitHubRepository = githubRepository,
                OwnerId = software.OwnerId,
                OwnerName = software.Owner != null ? software.Owner.FullName : string.Empty,
                OwnerLogin = software.Owner != null ? software.Owner.Login : string.Empty,
                IsInMyList = software.OwnerId == currentUserId || software.Members.Any(m => m.Id == currentUserId),
                OpenTicketsCount = openTicketsCount,
                Components = MapComponents(software),
                Releases = MapReleases(software),
                Environments = MapEnvironments(software),
                Developers = MapParticipatingDevelopers(software, counts)
            };
        }

        public async Task<bool> AddToMyListAsync(Guid softwareId, Guid currentUserId)
        {
            var software = await _repository.GetByIdWithDetailsAsync(softwareId);
            if (software == null)
            {
                return false;
            }

            var member = await _repository.GetUserByIdAsync(currentUserId);
            if (member == null || !member.IsActive)
            {
                throw new UnauthorizedAccessException("Пользователь не найден или деактивирован.");
            }

            if (!software.Members.Any(m => m.Id == currentUserId))
            {
                software.Members.Add(member);
                await _repository.SaveChangesAsync();
            }

            return true;
        }

        public async Task<SoftwareParamsDto?> GetSoftwareParamsAsync(Guid softwareId)
        {
            var software = await _repository.GetByIdWithDetailsAsync(softwareId);
            if (software == null)
            {
                return null;
            }

            var counts = await _repository.GetActiveTicketCountsAsync(softwareId);

            return new SoftwareParamsDto
            {
                SoftwareId = software.Id,
                SoftwareName = software.Name,
                Components = MapComponents(software),
                Releases = MapReleases(software),
                Environments = MapEnvironments(software),
                Developers = MapParticipatingDevelopers(software, counts)
            };
        }

        public async Task<ComponentDto> AddComponentAsync(Guid softwareId, CreateNamedItemDto dto, Guid currentUserId)
        {
            var software = await ValidateOwnerAccessAsync(softwareId, currentUserId);

            var name = dto.Name.Trim();
            if (string.IsNullOrWhiteSpace(name))
            {
                throw new ArgumentException("Название компонента обязательно.");
            }

            if (name.Length > 100)
            {
                throw new ArgumentException("Название компонента не может превышать 100 символов.");
            }

            if (software.Components.Any(c => string.Equals(c.Name, name, StringComparison.OrdinalIgnoreCase)))
            {
                throw new InvalidOperationException("Компонент с таким названием уже существует в этом ПО.");
            }

            var component = new Component
            {
                Id = Guid.NewGuid(),
                SoftwareId = software.Id,
                Name = name
            };

            _repository.AddComponent(component);
            await _repository.SaveChangesAsync();

            return new ComponentDto { Id = component.Id, Name = component.Name };
        }

        public async Task<ReleaseDto> AddReleaseAsync(Guid softwareId, CreateReleaseDto dto, Guid currentUserId)
        {
            var software = await ValidateOwnerAccessAsync(softwareId, currentUserId);

            var version = dto.VersionTag.Trim();
            if (string.IsNullOrWhiteSpace(version))
            {
                throw new ArgumentException("Тег версии обязателен.");
            }

            if (version.Length > 100)
            {
                throw new ArgumentException("Тег версии не может превышать 100 символов.");
            }

            if (software.Releases.Any(r => string.Equals(r.VersionTag, version, StringComparison.OrdinalIgnoreCase)))
            {
                throw new InvalidOperationException("Релиз с такой версией уже существует в этом ПО.");
            }

            var release = new Release
            {
                Id = Guid.NewGuid(),
                SoftwareId = software.Id,
                VersionTag = version,
                IsReleased = false
            };

            _repository.AddRelease(release);
            await _repository.SaveChangesAsync();

            return new ReleaseDto { Id = release.Id, VersionTag = release.VersionTag, IsReleased = release.IsReleased };
        }

        public async Task<EnvironmentDto> AddEnvironmentAsync(Guid softwareId, CreateNamedItemDto dto, Guid currentUserId)
        {
            var software = await ValidateOwnerAccessAsync(softwareId, currentUserId);

            var name = dto.Name.Trim();
            if (string.IsNullOrWhiteSpace(name))
            {
                throw new ArgumentException("Название окружения обязательно.");
            }

            if (name.Length > 100)
            {
                throw new ArgumentException("Название окружения не может превышать 100 символов.");
            }

            if (software.Environments.Any(e => string.Equals(e.Name, name, StringComparison.OrdinalIgnoreCase)))
            {
                throw new InvalidOperationException("Окружение с таким названием уже существует в этом ПО.");
            }

            var environment = new Environment
            {
                Id = Guid.NewGuid(),
                SoftwareId = software.Id,
                Name = name
            };

            _repository.AddEnvironment(environment);
            await _repository.SaveChangesAsync();

            return new EnvironmentDto { Id = environment.Id, Name = environment.Name };
        }

        public async Task<ReleaseDto> ToggleReleaseStatusAsync(Guid softwareId, Guid releaseId, Guid currentUserId)
        {
            var software = await ValidateOwnerAccessAsync(softwareId, currentUserId);

            var release = software.Releases.FirstOrDefault(r => r.Id == releaseId);
            if (release == null)
            {
                throw new KeyNotFoundException("Релиз не найден.");
            }

            release.IsReleased = !release.IsReleased;
            await _repository.SaveChangesAsync();

            return new ReleaseDto { Id = release.Id, VersionTag = release.VersionTag, IsReleased = release.IsReleased };
        }

        public async Task<List<UserDto>> UpdateDevelopersAsync(Guid softwareId, UpdateSoftwareDevelopersDto dto, Guid currentUserId)
        {
            var software = await ValidateOwnerAccessAsync(softwareId, currentUserId);
            var distinctIds = (dto.DeveloperIds ?? new List<Guid>()).Distinct().ToList();

            var developers = distinctIds.Count > 0
                ? await _repository.GetDevelopersByIdsAsync(distinctIds)
                : new List<User>();

            if (developers.Count != distinctIds.Count)
            {
                throw new ArgumentException("Один или несколько указанных разработчиков не найдены или деактивированы.");
            }

            var currentDevelopers = software.Members.Where(u => u.Role == UserRole.Developer).ToList();
            await EnsureDevelopersHaveNoActiveTicketsAsync(softwareId,
                currentDevelopers.Where(u => !distinctIds.Contains(u.Id)).Select(u => u.Id).ToArray());
            foreach (var existing in currentDevelopers)
            {
                if (!distinctIds.Contains(existing.Id))
                {
                    software.Members.Remove(existing);
                }
            }

            foreach (var dev in developers)
            {
                if (!software.Members.Any(m => m.Id == dev.Id))
                {
                    software.Members.Add(dev);
                }
            }

            await _repository.SaveChangesAsync();

            var counts = await _repository.GetActiveTicketCountsAsync(softwareId);
            return MapParticipatingDevelopers(software, counts);
        }

        private async Task<Software> ValidateOwnerAccessAsync(Guid softwareId, Guid currentUserId, bool includeDetails = true)
        {
            var software = includeDetails
                ? await _repository.GetByIdWithDetailsAsync(softwareId)
                : await _repository.GetByIdAsync(softwareId);
            if (software == null)
            {
                throw new KeyNotFoundException("Программное обеспечение не найдено.");
            }

            var member = await _repository.GetUserByIdAsync(currentUserId);
            if (member == null || !member.IsActive)
            {
                throw new UnauthorizedAccessException("Пользователь не найден или деактивирован.");
            }

            if (software.OwnerId != currentUserId)
            {
                throw new UnauthorizedAccessException("Только владелец программного обеспечения может изменять его конфигурацию.");
            }

            return software;
        }

        private static List<string> Normalize(IEnumerable<string>? items, int maxLength, string fieldName)
        {
            var list = (items ?? Enumerable.Empty<string>())
                .Select(x => x?.Trim() ?? string.Empty)
                .Where(x => x.Length > 0)
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();

            foreach (var item in list)
            {
                if (item.Length > maxLength)
                {
                    throw new ArgumentException($"Элемент '{item}' в поле '{fieldName}' превышает допустимую длину в {maxLength} символов.");
                }
            }

            return list;
        }

        private static List<ComponentDto> MapComponents(Software software)
        {
            return software.Components
                .OrderBy(c => c.Name)
                .Select(c => new ComponentDto { Id = c.Id, Name = c.Name })
                .ToList();
        }

        private static List<ReleaseDto> MapReleases(Software software)
        {
            return software.Releases
                .OrderBy(r => r.VersionTag)
                .Select(r => new ReleaseDto { Id = r.Id, VersionTag = r.VersionTag, IsReleased = r.IsReleased })
                .ToList();
        }

        private static List<EnvironmentDto> MapEnvironments(Software software)
        {
            return software.Environments
                .OrderBy(e => e.Name)
                .Select(e => new EnvironmentDto { Id = e.Id, Name = e.Name })
                .ToList();
        }

        private static List<UserDto> MapParticipatingDevelopers(Software software, Dictionary<Guid, int> ticketCounts)
        {
            return software.Members
                .Where(u => u.Role == UserRole.Developer)
                .Where(d => d.IsActive)
                .Select(d => ToUserDto(d, ticketCounts.GetValueOrDefault(d.Id, 0)))
                .OrderBy(d => d.FullName)
                .ToList();
        }

        private static UserDto ToUserDto(User developer, int activeTicketsCount)
        {
            return new UserDto
            {
                Id = developer.Id,
                Login = developer.Login,
                FullName = developer.FullName,
                Email = developer.Email,
                Position = developer.Position,
                Role = nameof(UserRole.Developer),
                IsActive = developer.IsActive,
                RegisteredByLogin = null,
                ActiveTicketsCount = activeTicketsCount
            };
        }
    }
}
