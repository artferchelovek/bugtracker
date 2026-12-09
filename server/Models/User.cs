using server.Models.Enums;

namespace server.Models
{
    public class User
    {
        public Guid Id { get; set; } = Guid.NewGuid();
        public string FullName { get; set; } = string.Empty;
        public string Login { get; set; } = string.Empty;
        public string PasswordHash { get; set; } = string.Empty;
        public string Position { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public long? GitHubUserId { get; set; }
        public string? GitHubLogin { get; set; }
        public string? GitHubProtectedTokens { get; set; }
        public bool IsActive { get; set; } = true;

        public Guid? RegisteredById { get; set; }
        public User? RegisteredBy { get; set; }

        public UserRole Role { get; set; }
        public ICollection<User> RegisteredUsers { get; set; } = new List<User>();

        public ICollection<Software> ParticipatingSoftwares { get; set; } = new List<Software>();
        public ICollection<Ticket> CreatedTickets { get; set; } = new List<Ticket>();
        public ICollection<Software> OwnedSoftwares { get; set; } = new List<Software>();
        public ICollection<Ticket> AssignedTickets { get; set; } = new List<Ticket>();
        public ICollection<Fix> SubmittedFixes { get; set; } = new List<Fix>();
    }
}
