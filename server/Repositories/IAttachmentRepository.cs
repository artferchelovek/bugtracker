using server.Models;

namespace server.Repositories
{
    public interface IAttachmentRepository
    {
        Task<TeamMember?> GetTeamMemberByIdAsync(Guid userId);
        Task<Ticket?> GetTicketInSoftwareAsync(Guid ticketId, Guid softwareId);
        Task<List<Attachment>> GetByTicketIdAsync(Guid ticketId, Guid softwareId);
        Task<Attachment?> GetByIdInTicketAsync(Guid attachmentId, Guid ticketId, Guid softwareId);
        void AddRange(IEnumerable<Attachment> attachments);
        void Remove(Attachment attachment);
        Task SaveChangesAsync();
    }
}
