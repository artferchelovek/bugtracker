using server.Models;

namespace server.Repositories
{
    public interface IAuthRepository
    {
        Task<User?> GetUserByLoginAsync(string login);
        Task<User?> GetUserByIdAsync(Guid id);
    }
}
