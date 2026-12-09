using server.Models.Enums;

namespace server.Models
{
    public class UserInvitation
    {
        public Guid Id { get; set; } = Guid.NewGuid();
        public string Email { get; set; } = string.Empty;
        public UserRole Role { get; set; }
        public Guid InvitedById { get; set; }
        public User InvitedBy { get; set; } = null!;
        public string TokenHash { get; set; } = string.Empty;
        public DateTime ExpiresAt { get; set; }
        public DateTime? UsedAt { get; set; }
    }
}
