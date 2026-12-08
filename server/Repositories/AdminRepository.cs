using server.Models.Enums;
using Microsoft.EntityFrameworkCore;
using server.Data;
using server.Models;

namespace server.Repositories
{
    public class AdminRepository : IAdminRepository
    {
        private readonly AppDbContext _context;

        public AdminRepository(AppDbContext context)
        {
            _context = context;
        }

        public async Task<bool> LoginExistsAsync(string login, Guid? exceptId = null)
        {
            var lower = login.Trim().ToLower();
            return await _context.Users.AnyAsync(u => (!exceptId.HasValue || u.Id != exceptId.Value) && u.Login.ToLower() == lower);
        }

        public async Task<bool> EmailExistsAsync(string email, Guid? exceptId = null)
        {
            var lower = email.Trim().ToLower();
            return await _context.Users.AnyAsync(m => (!exceptId.HasValue || m.Id != exceptId.Value) && m.Email.ToLower() == lower);
        }

        public async Task<User?> GetAdminByIdAsync(Guid id)
        {
            return await _context.Users.FirstOrDefaultAsync(a => a.Id == id && a.Role == UserRole.Admin && a.IsActive);
        }

        public void AddUser(User member)
        {
            _context.Users.Add(member);
        }

        public async Task<List<User>> GetAllUsersAsync()
        {
            return await _context.Users
                .Include(m => m.RegisteredBy)
                .OrderBy(m => m.FullName)
                .ToListAsync();
        }

        public async Task<User?> GetUserByIdAsync(Guid id)
        {
            return await _context.Users
                .Include(m => m.RegisteredBy)
                .FirstOrDefaultAsync(m => m.Id == id);
        }

        public async Task SaveChangesAsync()
        {
            await _context.SaveChangesAsync();
        }
    }
}
