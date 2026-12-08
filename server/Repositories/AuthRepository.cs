using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;

namespace server.Repositories
{
    public class AuthRepository : IAuthRepository
    {
        private readonly AppDbContext _context;

        public AuthRepository(AppDbContext context)
        {
            _context = context;
        }

        public async Task<User?> GetUserByLoginAsync(string login)
        {
            var lower = login.Trim().ToLower();
            return await _context.Users
                .Include(m => m.RegisteredBy)
                .FirstOrDefaultAsync(m => m.Login.ToLower() == lower);
        }

        public async Task<User?> GetUserByIdAsync(Guid id)
        {
            return await _context.Users
                .Include(m => m.RegisteredBy)
                .FirstOrDefaultAsync(m => m.Id == id);
        }
    }
}
