using Microsoft.EntityFrameworkCore;
using server.Data;
using server.DTOs;
using server.Models;
using server.Models.Enums;
using Environment = server.Models.Environment;

namespace server.Repositories
{
    public class SoftwareRepository : ISoftwareRepository
    {
        private readonly AppDbContext _context;

        public SoftwareRepository(AppDbContext context)
        {
            _context = context;
        }

        public async Task<bool> NameExistsAsync(string name)
        {
            return await _context.Softwares.AnyAsync(s => s.Name.ToLower() == name.ToLower());
        }

        public async Task<Software?> GetByIdAsync(Guid id)
        {
            return await _context.Softwares.FirstOrDefaultAsync(s => s.Id == id);
        }

        public async Task<bool> DeleteAsync(Guid id)
        {
            await using var transaction = await _context.Database.BeginTransactionAsync();
            var softwareIds = await _context.Database.SqlQuery<Guid>(
                $"""SELECT "Id" FROM "Softwares" WHERE "Id" = {id} FOR UPDATE""").ToListAsync();
            if (softwareIds.Count == 0)
            {
                return false;
            }

            var tickets = _context.Tickets.Where(t => t.SoftwareId == id);
            await tickets.Where(t => t.DuplicateOfId != null)
                .ExecuteUpdateAsync(setters => setters.SetProperty(t => t.DuplicateOfId, (Guid?)null));
            await tickets.ExecuteDeleteAsync();

            await _context.Softwares.Where(s => s.Id == id).ExecuteDeleteAsync();
            await transaction.CommitAsync();
            return true;
        }

        public async Task<Software?> GetByIdWithDetailsAsync(Guid id)
        {
            return await _context.Softwares
                .AsSplitQuery()
                .Include(s => s.Owner)
                .Include(s => s.Components)
                .Include(s => s.Releases)
                .Include(s => s.Environments)
                .Include(s => s.Members)
                .FirstOrDefaultAsync(s => s.Id == id);
        }

        public async Task<int> GetOpenTicketsCountAsync(Guid softwareId)
        {
            return await _context.Tickets
                .AsNoTracking()
                .CountAsync(t => t.SoftwareId == softwareId && t.Status != TicketStatus.CLOSED && t.Status != TicketStatus.DRAFT);
        }

        public async Task<List<SoftwareDto>> GetSoftwaresAsync(bool myOnly, Guid currentUserId, string? search = null)
        {
            var query = _context.Softwares.AsNoTracking();

            if (myOnly)
            {
                query = query.Where(s => s.OwnerId == currentUserId || s.Members.Any(m => m.Id == currentUserId));
            }

            if (!string.IsNullOrWhiteSpace(search))
            {
                var trimmedSearch = search.Trim().ToLower();
                query = query.Where(s => s.Name.ToLower().Contains(trimmedSearch)
                    || (s.Owner != null && s.Owner.FullName.ToLower().Contains(trimmedSearch)));
            }

            return await query
                .OrderBy(s => s.Name)
                .Select(s => new SoftwareDto
                {
                    Id = s.Id,
                    Name = s.Name,
                    GitHubRepositoryId = s.GitHubRepositoryId,
                    CanDelete = s.OwnerId == currentUserId && s.Owner != null
                        && s.Owner.Role == UserRole.Tester && s.Owner.IsActive,
                    ContactEmail = s.ContactEmail,
                    TechStack = s.TechStack,
                    OwnerId = s.OwnerId,
                    OwnerName = s.Owner != null ? s.Owner.FullName : string.Empty,
                    OwnerLogin = s.Owner != null ? s.Owner.Login : string.Empty,
                    IsInMyList = s.OwnerId == currentUserId || s.Members.Any(m => m.Id == currentUserId),
                    ComponentsCount = s.Components.Count(),
                    ReleasesCount = s.Releases.Count(),
                    EnvironmentsCount = s.Environments.Count(),
                    OpenTicketsCount = s.Tickets.Count(t => t.Status != TicketStatus.CLOSED && t.Status != TicketStatus.DRAFT)
                })
                .ToListAsync();
        }

        public async Task<List<User>> GetActiveDevelopersAsync()
        {
            return await _context.Users.Where(u => u.Role == UserRole.Developer)
                .AsNoTracking()
                .Where(d => d.IsActive)
                .OrderBy(d => d.FullName)
                .ToListAsync();
        }

        public async Task<Dictionary<Guid, int>> GetActiveTicketCountsAsync(
            Guid? softwareId = null, Guid[]? accessibleLinkedProjects = null)
        {
            var query = _context.Tickets
                .AsNoTracking()
                .Where(t => t.AssigneeId != null && t.Status != TicketStatus.CLOSED && t.Status != TicketStatus.DRAFT);

            if (softwareId.HasValue)
            {
                query = query.Where(t => t.SoftwareId == softwareId.Value);
            }
            else
            {
                var allowed = accessibleLinkedProjects ?? Array.Empty<Guid>();
                query = query.Where(t => t.Software!.GitHubRepositoryId == null || allowed.Contains(t.SoftwareId));
            }

            return await query
                .GroupBy(t => t.AssigneeId!.Value)
                .Select(g => new { DeveloperId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.DeveloperId, x => x.Count);
        }

        public Task<Dictionary<Guid, long>> GetLinkedRepositoryIdsAsync(CancellationToken ct)
        {
            return _context.Softwares.Where(s => s.GitHubRepositoryId.HasValue)
                .ToDictionaryAsync(s => s.Id, s => s.GitHubRepositoryId!.Value, ct);
        }

        public async Task<User?> GetUserByIdAsync(Guid userId)
        {
            return await _context.Users
                .Include(m => m.ParticipatingSoftwares)
                .FirstOrDefaultAsync(m => m.Id == userId);
        }

        public async Task<List<User>> GetDevelopersByIdsAsync(IEnumerable<Guid> ids)
        {
            return await _context.Users.Where(u => u.Role == UserRole.Developer)
                .Where(d => ids.Contains(d.Id) && d.IsActive)
                .ToListAsync();
        }

        public Task<List<User>> GetActiveTeamMembersByIdsAsync(IEnumerable<Guid> ids)
        {
            return _context.Users.Where(u => ids.Contains(u.Id) && u.IsActive
                && (u.Role == UserRole.Tester || u.Role == UserRole.Developer)).ToListAsync();
        }

        public void Add(Software software)
        {
            _context.Softwares.Add(software);
        }

        public void AddComponent(Component component)
        {
            _context.Components.Add(component);
        }

        public void AddRelease(Release release)
        {
            _context.Releases.Add(release);
        }

        public void AddEnvironment(Environment environment)
        {
            _context.Environments.Add(environment);
        }

        public async Task SaveChangesAsync()
        {
            await _context.SaveChangesAsync();
        }
    }
}
