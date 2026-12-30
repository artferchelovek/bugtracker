namespace server.Models
{
    public class TicketNotification
    {
        public Guid Id { get; set; } = Guid.NewGuid();
        public Guid RecipientId { get; set; }
        public Guid TicketId { get; set; }
        public Ticket Ticket { get; set; } = null!;
        public bool IsAssignment { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime? ReadAt { get; set; }
        public DateTime? NextEmailAttemptAt { get; set; }
        public int EmailAttempts { get; set; }
    }
}
