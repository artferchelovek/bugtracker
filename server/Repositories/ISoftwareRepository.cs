using server.DTOs;
using server.Models;
using Environment = server.Models.Environment;

namespace server.Repositories
{
    public interface ISoftwareRepository
    {
        Task<bool> NameExistsAsync(string name);
        Task<Software?> GetByIdAsync(Guid id);
        Task<Software?> GetByIdWithDetailsAsync(Guid id);
        Task<int> GetOpenTicketsCountAsync(Guid softwareId);
        Task<List<SoftwareDto>> GetSoftwaresAsync(bool myOnly, Guid currentUserId, string? search = null);
        Task<List<User>> GetActiveDevelopersAsync();
        Task<Dictionary<Guid, int>> GetActiveTicketCountsAsync(Guid? softwareId = null, Guid[]? accessibleLinkedProjects = null);
        Task<Dictionary<Guid, long>> GetLinkedRepositoryIdsAsync(CancellationToken ct);
        Task<User?> GetUserByIdAsync(Guid userId);
        Task<List<User>> GetDevelopersByIdsAsync(IEnumerable<Guid> ids);
        Task<List<User>> GetActiveTeamMembersByIdsAsync(IEnumerable<Guid> ids);
        void Add(Software software);
        void AddComponent(Component component);
        void AddRelease(Release release);
        void AddEnvironment(Environment environment);
        Task<bool> DeleteAsync(Guid id);
        Task SaveChangesAsync();
    }
}
