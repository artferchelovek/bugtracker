using server.DTOs;
using server.Models;
using Environment = server.Models.Environment;

namespace server.Repositories
{
    public interface ITicketRepository
    {
        Task<bool> SoftwareExistsAsync(Guid softwareId);
        Task<TeamMember?> GetTeamMemberByIdAsync(Guid userId);
        Task<Component?> GetComponentInSoftwareAsync(Guid componentId, Guid softwareId);
        Task<Environment?> GetEnvironmentInSoftwareAsync(Guid environmentId, Guid softwareId);
        Task<Release?> GetReleaseInSoftwareAsync(Guid releaseId, Guid softwareId);
        Task<Developer?> GetDeveloperInSoftwareAsync(Guid developerId, Guid softwareId);
        Task<bool> TicketExistsInSoftwareAsync(Guid ticketId, Guid softwareId);
        Task<bool> HasDuplicatesAsync(Guid ticketId);
        Task<List<TicketListItemDto>> GetTicketsAsync(Guid softwareId, Guid currentUserId, TicketFilterDto filter);
        Task<TicketSummaryDto> GetSummaryAsync(Guid softwareId, Guid currentUserId);
        Task<Ticket?> GetByIdAsync(Guid ticketId, Guid softwareId);
        Task<Ticket?> GetByIdWithDetailsAsync(Guid ticketId, Guid softwareId);
        void Add(Ticket ticket);
        void Remove(Ticket ticket);
        void AddFix(Fix fix);
        void AddComment(Comment comment);
        void AddHistoryRange(IEnumerable<TicketHistory> entries);
        Task SaveChangesAsync();
    }
}
