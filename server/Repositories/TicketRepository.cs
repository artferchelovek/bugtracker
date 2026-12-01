using Microsoft.EntityFrameworkCore;
using server.Data;
using server.DTOs;
using server.Models;
using server.Models.Enums;
using Environment = server.Models.Environment;

namespace server.Repositories
{
    public class TicketRepository : ITicketRepository
    {
        private readonly AppDbContext _context;

        public TicketRepository(AppDbContext context)
        {
            _context = context;
        }

        public async Task<bool> SoftwareExistsAsync(Guid softwareId)
        {
            return await _context.Softwares.AnyAsync(s => s.Id == softwareId);
        }

        public async Task<bool> AdministratorExistsAsync(Guid userId)
        {
            return await _context.Administrators.AsNoTracking().AnyAsync(a => a.Id == userId);
        }

        public async Task<TeamMember?> GetTeamMemberByIdAsync(Guid userId)
        {
            return await _context.TeamMembers.FirstOrDefaultAsync(m => m.Id == userId);
        }

        public async Task<Component?> GetComponentInSoftwareAsync(Guid componentId, Guid softwareId)
        {
            return await _context.Components
                .FirstOrDefaultAsync(c => c.Id == componentId && c.SoftwareId == softwareId);
        }

        public async Task<Environment?> GetEnvironmentInSoftwareAsync(Guid environmentId, Guid softwareId)
        {
            return await _context.Environments
                .FirstOrDefaultAsync(e => e.Id == environmentId && e.SoftwareId == softwareId);
        }

        public async Task<Release?> GetReleaseInSoftwareAsync(Guid releaseId, Guid softwareId)
        {
            return await _context.Releases
                .FirstOrDefaultAsync(r => r.Id == releaseId && r.SoftwareId == softwareId);
        }

        public async Task<Developer?> GetDeveloperInSoftwareAsync(Guid developerId, Guid softwareId)
        {
            return await _context.Developers
                .FirstOrDefaultAsync(d => d.Id == developerId && d.IsActive && d.ParticipatingSoftwares.Any(s => s.Id == softwareId));
        }

        public async Task<bool> NonDraftTicketExistsInSoftwareAsync(Guid ticketId, Guid softwareId)
        {
            return await _context.Tickets.AnyAsync(t =>
                t.Id == ticketId &&
                t.SoftwareId == softwareId &&
                t.Status != TicketStatus.DRAFT);
        }

        public async Task<bool> HasDuplicatesAsync(Guid ticketId)
        {
            return await _context.Tickets.AnyAsync(t => t.DuplicateOfId == ticketId);
        }

        public async Task<List<TicketListItemDto>> GetTicketsAsync(Guid softwareId, Guid currentUserId, TicketFilterDto filter)
        {
            var query = _context.Tickets
                .AsNoTracking()
                .Where(t => t.SoftwareId == softwareId && (t.Status != TicketStatus.DRAFT || t.ReporterId == currentUserId));

            if (filter.Status.HasValue)
            {
                query = query.Where(t => t.Status == filter.Status.Value);
            }
            else if (filter.ActiveOnly)
            {
                query = query.Where(t => t.Status != TicketStatus.CLOSED && t.Status != TicketStatus.DRAFT);
            }

            if (filter.Priority.HasValue)
            {
                query = query.Where(t => t.Priority == filter.Priority.Value);
            }

            if (filter.ComponentId.HasValue)
            {
                query = query.Where(t => t.ComponentId == filter.ComponentId.Value);
            }

            if (filter.AssigneeId.HasValue)
            {
                query = query.Where(t => t.AssigneeId == filter.AssigneeId.Value);
            }

            if (filter.ReporterId.HasValue)
            {
                query = query.Where(t => t.ReporterId == filter.ReporterId.Value);
            }

            if (filter.AssignedToMe)
            {
                query = query.Where(t => t.AssigneeId == currentUserId);
            }

            if (filter.CreatedByMe)
            {
                query = query.Where(t => t.ReporterId == currentUserId);
            }

            if (filter.VerificationQueue)
            {
                query = query.Where(t => t.Status == TicketStatus.READY_FOR_TEST || t.Status == TicketStatus.REJECTED);
            }

            if (filter.Overdue)
            {
                var now = DateTime.UtcNow;
                query = query.Where(t => t.Deadline.HasValue && t.Deadline.Value < now && t.Status != TicketStatus.CLOSED && t.Status != TicketStatus.DRAFT);
            }

            if (!string.IsNullOrWhiteSpace(filter.Search))
            {
                var trimmedSearch = filter.Search.Trim().ToLower();
                query = query.Where(t =>
                    t.Title.ToLower().Contains(trimmedSearch) ||
                    t.Description.ToLower().Contains(trimmedSearch) ||
                    t.StepsToReproduce.ToLower().Contains(trimmedSearch));
            }

            return await query
                .OrderByDescending(t => t.UpdatedAt)
                .Select(t => new TicketListItemDto
                {
                    Id = t.Id,
                    Title = t.Title,
                    StepsToReproduce = t.StepsToReproduce,
                    Status = t.Status,
                    Priority = t.Priority,
                    Deadline = t.Deadline,
                    RejectionReason = t.RejectionReason,
                    StatusReasonText = t.StatusReasonText,
                    SoftwareId = t.SoftwareId,
                    ComponentId = t.ComponentId,
                    ComponentName = t.Component != null ? t.Component.Name : string.Empty,
                    EnvironmentId = t.EnvironmentId,
                    EnvironmentName = t.Environment != null ? t.Environment.Name : string.Empty,
                    FoundInReleaseId = t.FoundInReleaseId,
                    FoundInReleaseTag = t.FoundInRelease != null ? t.FoundInRelease.VersionTag : string.Empty,
                    FixedInReleaseId = t.FixedInReleaseId,
                    FixedInReleaseTag = t.FixedInRelease != null ? t.FixedInRelease.VersionTag : null,
                    ReporterId = t.ReporterId,
                    ReporterName = t.Reporter != null ? t.Reporter.FullName : string.Empty,
                    AssigneeId = t.AssigneeId,
                    AssigneeName = t.Assignee != null ? t.Assignee.FullName : null,
                    LatestFixUrl = t.Fixes.OrderByDescending(f => f.SubmittedAt).Select(f => f.MrCommitUrl).FirstOrDefault(),
                    LatestVerifiedEnvName = t.Fixes.OrderByDescending(f => f.SubmittedAt).Select(f => f.VerifiedOn != null ? f.VerifiedOn.Name : null).FirstOrDefault(),
                    CreatedAt = t.CreatedAt,
                    UpdatedAt = t.UpdatedAt,
                    FixesCount = t.Fixes.Count(),
                    CommentsCount = t.Comments.Count(),
                    AttachmentsCount = t.Attachments.Count()
                })
                .ToListAsync();
        }

        public async Task<TicketSummaryDto> GetSummaryAsync(Guid softwareId, Guid currentUserId)
        {
            var summary = await _context.Softwares
                .AsNoTracking()
                .Where(s => s.Id == softwareId)
                .Select(s => new TicketSummaryDto
                {
                    AssignedToMeActiveCount = s.Tickets.Count(t =>
                        t.AssigneeId == currentUserId &&
                        t.Status != TicketStatus.CLOSED &&
                        t.Status != TicketStatus.DRAFT),
                    InProgressByMeCount = s.Tickets.Count(t =>
                        t.AssigneeId == currentUserId &&
                        t.Status == TicketStatus.IN_PROGRESS),
                    ReadyForTestCount = s.Tickets.Count(t => t.Status == TicketStatus.READY_FOR_TEST),
                    RejectedCount = s.Tickets.Count(t => t.Status == TicketStatus.REJECTED),
                    BlockersCount = s.Tickets.Count(t =>
                        t.Priority == Priority.P0_BLOCKER &&
                        t.Status != TicketStatus.CLOSED &&
                        t.Status != TicketStatus.DRAFT)
                })
                .FirstOrDefaultAsync();

            return summary ?? new TicketSummaryDto();
        }

        public async Task<Ticket?> GetByIdAsync(Guid ticketId, Guid softwareId)
        {
            return await _context.Tickets
                .FirstOrDefaultAsync(t => t.Id == ticketId && t.SoftwareId == softwareId);
        }

        public async Task<Ticket?> GetByIdWithDetailsAsync(Guid ticketId, Guid softwareId)
        {
            return await _context.Tickets
                .AsSplitQuery()
                .Include(t => t.Software)
                .Include(t => t.Component)
                .Include(t => t.Environment)
                .Include(t => t.FoundInRelease)
                .Include(t => t.FixedInRelease)
                .Include(t => t.Reporter)
                .Include(t => t.Assignee)
                .Include(t => t.DuplicateOf)
                .Include(t => t.Fixes)
                    .ThenInclude(f => f.Developer)
                .Include(t => t.Fixes)
                    .ThenInclude(f => f.VerifiedOn)
                .Include(t => t.Comments)
                    .ThenInclude(c => c.Author)
                .Include(t => t.Attachments)
                    .ThenInclude(a => a.UploadedBy)
                .Include(t => t.History)
                    .ThenInclude(h => h.ChangedBy)
                .FirstOrDefaultAsync(t => t.Id == ticketId && t.SoftwareId == softwareId);
        }

        public async Task<bool> TryTakeTicketInWorkAsync(
            Guid ticketId,
            Guid softwareId,
            TicketStatus expectedStatus,
            Guid? expectedAssigneeId,
            Guid developerId,
            DateTime updatedAt,
            IEnumerable<TicketHistory> historyEntries)
        {
            _context.ChangeTracker.Clear();

            await using var transaction = await _context.Database.BeginTransactionAsync();

            var query = _context.Tickets.Where(t =>
                t.Id == ticketId &&
                t.SoftwareId == softwareId &&
                t.Status == expectedStatus);

            query = expectedAssigneeId.HasValue
                ? query.Where(t => t.AssigneeId == expectedAssigneeId.Value)
                : query.Where(t => t.AssigneeId == null);

            var affected = await query.ExecuteUpdateAsync(setters => setters
                .SetProperty(t => t.Status, TicketStatus.IN_PROGRESS)
                .SetProperty(t => t.AssigneeId, developerId)
                .SetProperty(t => t.UpdatedAt, updatedAt));

            if (affected != 1)
            {
                return false;
            }

            _context.TicketHistories.AddRange(historyEntries);
            await _context.SaveChangesAsync();
            await transaction.CommitAsync();

            return true;
        }

        public void Add(Ticket ticket)
        {
            _context.Tickets.Add(ticket);
        }

        public void Remove(Ticket ticket)
        {
            _context.Tickets.Remove(ticket);
        }

        public void AddFix(Fix fix)
        {
            _context.Fixes.Add(fix);
        }

        public void AddComment(Comment comment)
        {
            _context.Comments.Add(comment);
        }

        public void AddHistoryRange(IEnumerable<TicketHistory> entries)
        {
            _context.TicketHistories.AddRange(entries);
        }

        public async Task SaveChangesAsync()
        {
            await _context.SaveChangesAsync();
        }
    }
}
