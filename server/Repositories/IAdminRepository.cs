using server.Models;

namespace server.Repositories
{
    public interface IAdminRepository
    {
        Task<bool> LoginExistsAsync(string login, Guid? exceptId = null);
        Task<bool> EmailExistsAsync(string email, Guid? exceptId = null);
        Task<User?> GetAdminByIdAsync(Guid id);
        void AddUser(User member);
        Task<List<User>> GetAllUsersAsync();
        Task<User?> GetUserByIdAsync(Guid id);
        Task SaveChangesAsync();
    }
}
