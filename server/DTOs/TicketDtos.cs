using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Mvc;
using server.Models.Enums;

namespace server.DTOs
{
    public class CreateTicketDto
    {
        [Required(ErrorMessage = "Название тикета обязательно.")]
        [MaxLength(300, ErrorMessage = "Название тикета не может превышать 300 символов.")]
        public string Title { get; set; } = string.Empty;

        public string? Description { get; set; }
        public string? StepsToReproduce { get; set; }

        [Required(ErrorMessage = "Компонент обязателен.")]
        public Guid ComponentId { get; set; }

        [Required(ErrorMessage = "Окружение обязательно.")]
        public Guid EnvironmentId { get; set; }

        [Required(ErrorMessage = "Релиз обнаружения обязателен.")]
        public Guid FoundInReleaseId { get; set; }

        public Priority Priority { get; set; } = Priority.P3_MEDIUM;
        public DateTime? Deadline { get; set; }
        public Guid? AssigneeId { get; set; }
        public bool IsDraft { get; set; }
    }

    public class UpdateTicketDto
    {
        [Required(ErrorMessage = "Название тикета обязательно.")]
        [MaxLength(300, ErrorMessage = "Название тикета не может превышать 300 символов.")]
        public string Title { get; set; } = string.Empty;

        public string? Description { get; set; }
        public string? StepsToReproduce { get; set; }

        [Required(ErrorMessage = "Компонент обязателен.")]
        public Guid ComponentId { get; set; }

        [Required(ErrorMessage = "Окружение обязательно.")]
        public Guid EnvironmentId { get; set; }

        [Required(ErrorMessage = "Релиз обнаружения обязателен.")]
        public Guid FoundInReleaseId { get; set; }

        public Priority Priority { get; set; } = Priority.P3_MEDIUM;
        public DateTime? Deadline { get; set; }
        public Guid? AssigneeId { get; set; }
    }

    public class SubmitFixDto
    {
        [MaxLength(1000, ErrorMessage = "Ссылка не может превышать 1000 символов.")]
        public string MrCommitUrl { get; set; } = string.Empty;
        [System.Text.Json.Serialization.JsonPropertyName("github_pull_request_number")]
        public int? GitHubPullRequestNumber { get; set; }

        [Required(ErrorMessage = "Окружение проверки обязательно.")]
        public Guid VerifiedOnEnvId { get; set; }

        public string? CommentText { get; set; }
    }

    public class RejectTicketDto
    {
        [Required(ErrorMessage = "Причина отклонения обязательна.")]
        public RejectionReason RejectionReason { get; set; }

        [Required(ErrorMessage = "Текстовое пояснение причины отклонения обязательно.")]
        public string ReasonText { get; set; } = string.Empty;

        public Guid? DuplicateOfId { get; set; }
    }

    public class CloseTicketDto
    {
        [Required(ErrorMessage = "Релиз исправления обязателен.")]
        public Guid FixedInReleaseId { get; set; }
    }

    public class TicketReasonDto
    {
        [Required(ErrorMessage = "Причина обязательна.")]
        public string ReasonText { get; set; } = string.Empty;
    }

    public class TicketFilterDto
    {
        [FromQuery(Name = "status")]
        public TicketStatus? Status { get; set; }

        [FromQuery(Name = "priority")]
        public Priority? Priority { get; set; }

        [FromQuery(Name = "component_id")]
        public Guid? ComponentId { get; set; }

        [FromQuery(Name = "assignee_id")]
        public Guid? AssigneeId { get; set; }

        [FromQuery(Name = "reporter_id")]
        public Guid? ReporterId { get; set; }

        [FromQuery(Name = "active_only")]
        public bool ActiveOnly { get; set; }

        [FromQuery(Name = "assigned_to_me")]
        public bool AssignedToMe { get; set; }

        [FromQuery(Name = "created_by_me")]
        public bool CreatedByMe { get; set; }

        [FromQuery(Name = "verification_queue")]
        public bool VerificationQueue { get; set; }

        [FromQuery(Name = "overdue")]
        public bool Overdue { get; set; }

        [FromQuery(Name = "search")]
        public string? Search { get; set; }
    }

    public class TicketListItemDto
    {
        public Guid Id { get; set; }
        public string Title { get; set; } = string.Empty;
        public string StepsToReproduce { get; set; } = string.Empty;
        public TicketStatus Status { get; set; }
        public Priority Priority { get; set; }
        public DateTime? Deadline { get; set; }
        public RejectionReason? RejectionReason { get; set; }
        public string? StatusReasonText { get; set; }
        public Guid SoftwareId { get; set; }
        public Guid ComponentId { get; set; }
        public string ComponentName { get; set; } = string.Empty;
        public Guid EnvironmentId { get; set; }
        public string EnvironmentName { get; set; } = string.Empty;
        public Guid FoundInReleaseId { get; set; }
        public string FoundInReleaseTag { get; set; } = string.Empty;
        public Guid? FixedInReleaseId { get; set; }
        public string? FixedInReleaseTag { get; set; }
        public Guid ReporterId { get; set; }
        public string ReporterName { get; set; } = string.Empty;
        public Guid? AssigneeId { get; set; }
        public string? AssigneeName { get; set; }
        public string? LatestFixUrl { get; set; }
        public string? LatestVerifiedEnvName { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime UpdatedAt { get; set; }
        public int FixesCount { get; set; }
        public int CommentsCount { get; set; }
        public int AttachmentsCount { get; set; }
    }

    public class FixDto
    {
        public Guid Id { get; set; }
        public Guid TicketId { get; set; }
        public Guid DeveloperId { get; set; }
        public string DeveloperName { get; set; } = string.Empty;
        public string MrCommitUrl { get; set; } = string.Empty;
        public Guid VerifiedOnEnvId { get; set; }
        public string VerifiedOnEnvName { get; set; } = string.Empty;
        public string? CommentText { get; set; }
        public DateTime SubmittedAt { get; set; }
    }

    public class CommentDto
    {
        public Guid Id { get; set; }
        public Guid TicketId { get; set; }
        public Guid AuthorId { get; set; }
        public string AuthorName { get; set; } = string.Empty;
        public string AuthorRole { get; set; } = string.Empty;
        public string Text { get; set; } = string.Empty;
        public Dictionary<string, int> Reactions { get; set; } = new();
        public DateTime CreatedAt { get; set; }
        public DateTime? UpdatedAt { get; set; }
    }

    public class AttachmentDto
    {
        public Guid Id { get; set; }
        public Guid TicketId { get; set; }
        public string FileName { get; set; } = string.Empty;
        public long FileSize { get; set; }
        public string StorageUrl { get; set; } = string.Empty;
        public Guid? UploadedById { get; set; }
        public string? UploadedByName { get; set; }
        public DateTime UploadedAt { get; set; }
    }

    public class TicketHistoryDto
    {
        public Guid Id { get; set; }
        public Guid TicketId { get; set; }
        public Guid? ChangedById { get; set; }
        public string? ChangedByName { get; set; }
        public string FieldChanged { get; set; } = string.Empty;
        public string? OldValue { get; set; }
        public string? NewValue { get; set; }
        public RejectionReason? RejectionReason { get; set; }
        public DateTime ChangedAt { get; set; }
        public string FormattedEntry { get; set; } = string.Empty;
    }

    public class TicketDetailsDto
    {
        public Guid Id { get; set; }
        public string Title { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public string StepsToReproduce { get; set; } = string.Empty;
        public TicketStatus Status { get; set; }
        public Priority Priority { get; set; }
        public DateTime? Deadline { get; set; }
        public RejectionReason? RejectionReason { get; set; }
        public string? StatusReasonText { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime UpdatedAt { get; set; }
        public Guid SoftwareId { get; set; }
        public string SoftwareName { get; set; } = string.Empty;
        public Guid ComponentId { get; set; }
        public string ComponentName { get; set; } = string.Empty;
        public Guid EnvironmentId { get; set; }
        public string EnvironmentName { get; set; } = string.Empty;
        public Guid FoundInReleaseId { get; set; }
        public string FoundInReleaseTag { get; set; } = string.Empty;
        public Guid? FixedInReleaseId { get; set; }
        public string? FixedInReleaseTag { get; set; }
        public Guid ReporterId { get; set; }
        public string ReporterName { get; set; } = string.Empty;
        public Guid? AssigneeId { get; set; }
        public string? AssigneeName { get; set; }
        public Guid? DuplicateOfId { get; set; }
        public string? DuplicateOfTitle { get; set; }
        public List<FixDto> Fixes { get; set; } = new();
        public List<CommentDto> Comments { get; set; } = new();
        public List<AttachmentDto> Attachments { get; set; } = new();
        public List<TicketHistoryDto> History { get; set; } = new();
    }

    public class TicketSummaryDto
    {
        public int AssignedToMeActiveCount { get; set; }
        public int InProgressByMeCount { get; set; }
        public int ReadyForTestCount { get; set; }
        public int RejectedCount { get; set; }
        public int BlockersCount { get; set; }
    }
}
