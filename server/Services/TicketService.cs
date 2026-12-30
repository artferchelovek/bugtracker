using Microsoft.EntityFrameworkCore;
using server.Data;
using server.DTOs;
using server.Models;
using server.Models.Enums;
using server.Repositories;

namespace server.Services
{
    public class TicketService : ITicketService
    {
        private readonly ITicketRepository _repository;
        private readonly IAttachmentStorage _attachmentStorage;
        private readonly GitHubProjectService _github;
        private readonly AppDbContext _db;
        private readonly TicketNotificationService _notifications;

        public TicketService(ITicketRepository repository, IAttachmentStorage attachmentStorage, GitHubProjectService github,
            AppDbContext db, TicketNotificationService notifications)
        {
            _repository = repository;
            _attachmentStorage = attachmentStorage;
            _github = github;
            _db = db;
            _notifications = notifications;
        }

        public async Task<List<TicketListItemDto>> GetTicketsAsync(Guid softwareId, Guid currentUserId, TicketFilterDto filter)
        {
            await EnsureActiveUserAsync(currentUserId);
            await EnsureSoftwareExistsAsync(softwareId);
            return await _repository.GetTicketsAsync(softwareId, currentUserId, filter);
        }

        public async Task<TicketSummaryDto> GetSummaryAsync(Guid softwareId, Guid currentUserId)
        {
            await EnsureActiveUserAsync(currentUserId);
            await EnsureSoftwareExistsAsync(softwareId);
            return await _repository.GetSummaryAsync(softwareId, currentUserId);
        }

        public async Task<TicketDetailsDto?> GetTicketByIdAsync(Guid softwareId, Guid ticketId, Guid currentUserId)
        {
            await EnsureActiveUserAsync(currentUserId);
            var ticket = await _repository.GetByIdWithDetailsAsync(ticketId, softwareId);
            if (ticket == null || (ticket.Status == TicketStatus.DRAFT && ticket.ReporterId != currentUserId))
            {
                return null;
            }

            return MapToDetailsDto(ticket);
        }

        public async Task<TicketDetailsDto> CreateTicketAsync(Guid softwareId, CreateTicketDto dto, Guid currentUserId)
        {
            var tester = await GetRequiredTesterAsync(currentUserId);
            await EnsureSoftwareExistsAsync(softwareId);

            var title = ValidateRequiredText(dto.Title, "Название тикета обязательно.");
            if (title.Length > 300)
            {
                throw new ArgumentException("Название тикета не может превышать 300 символов.");
            }

            var description = dto.IsDraft
                ? (dto.Description?.Trim() ?? string.Empty)
                : ValidateRequiredText(dto.Description, "Описание проблемы обязательно.");

            var steps = dto.IsDraft
                ? (dto.StepsToReproduce?.Trim() ?? string.Empty)
                : ValidateRequiredText(dto.StepsToReproduce, "Шаги воспроизведения обязательны.");

            var deadline = ValidateDeadline(dto.Deadline, null);

            var (component, environment, foundInRelease, assignee) = await ValidateSoftwareItemsAsync(
                softwareId,
                dto.ComponentId,
                dto.EnvironmentId,
                dto.FoundInReleaseId,
                dto.AssigneeId);

            var now = DateTime.UtcNow;
            var initialStatus = dto.IsDraft ? TicketStatus.DRAFT : TicketStatus.OPEN;

            var ticket = new Ticket
            {
                Id = Guid.NewGuid(),
                Title = title,
                Description = description,
                StepsToReproduce = steps,
                Status = initialStatus,
                Priority = dto.Priority,
                Deadline = deadline,
                CreatedAt = now,
                UpdatedAt = now,
                SoftwareId = softwareId,
                ComponentId = component.Id,
                EnvironmentId = environment.Id,
                FoundInReleaseId = foundInRelease.Id,
                ReporterId = tester.Id,
                AssigneeId = assignee?.Id
            };

            var history = new List<TicketHistory>
            {
                CreateHistoryEntry(ticket.Id, tester.Id, "status", null, initialStatus.ToString(), now)
            };

            _repository.Add(ticket);
            _repository.AddHistoryRange(history);
            if (!dto.IsDraft)
                await _notifications.StageAsync(ticket, opened: true);
            await _repository.SaveChangesAsync();

            var created = await _repository.GetByIdWithDetailsAsync(ticket.Id, softwareId);
            return MapToDetailsDto(created!);
        }

        public async Task<TicketDetailsDto> PublishTicketAsync(Guid softwareId, Guid ticketId, Guid currentUserId)
        {
            var tester = await GetRequiredTesterAsync(currentUserId);
            await using var transaction = await _db.Database.BeginTransactionAsync();
            await LockTicketAsync(ticketId, softwareId);
            var ticket = await GetRequiredTicketAsync(ticketId, softwareId);

            if (ticket.ReporterId != tester.Id)
            {
                throw new UnauthorizedAccessException("Только автор черновика может опубликовать тикет.");
            }

            if (ticket.Status != TicketStatus.DRAFT)
            {
                throw new InvalidOperationException("Опубликовать можно только тикет в статусе черновика.");
            }

            ValidateRequiredText(ticket.Title, "Название тикета обязательно для публикации.");
            ValidateRequiredText(ticket.Description, "Описание проблемы обязательно для публикации.");
            ValidateRequiredText(ticket.StepsToReproduce, "Шаги воспроизведения обязательны для публикации.");

            var now = DateTime.UtcNow;
            ticket.Status = TicketStatus.OPEN;
            ticket.UpdatedAt = now;

            var history = CreateHistoryEntry(ticket.Id, tester.Id, "status", TicketStatus.DRAFT.ToString(), TicketStatus.OPEN.ToString(), now);
            _repository.AddHistoryRange(new[] { history });
            await _notifications.StageAsync(ticket, opened: true);
            await _repository.SaveChangesAsync();
            await transaction.CommitAsync();

            var updated = await _repository.GetByIdWithDetailsAsync(ticket.Id, softwareId);
            return MapToDetailsDto(updated!);
        }

        public async Task<TicketDetailsDto> UpdateTicketAsync(Guid softwareId, Guid ticketId, UpdateTicketDto dto, Guid currentUserId)
        {
            var tester = await GetRequiredTesterAsync(currentUserId);
            await using var transaction = await _db.Database.BeginTransactionAsync();
            await LockTicketAsync(ticketId, softwareId);
            var ticket = await GetRequiredTicketAsync(ticketId, softwareId);

            if (ticket.Status == TicketStatus.DRAFT && ticket.ReporterId != tester.Id)
            {
                throw new KeyNotFoundException("Тикет не найден в выбранном проекте.");
            }

            if (ticket.Status == TicketStatus.CLOSED)
            {
                throw new InvalidOperationException("Нельзя редактировать закрытый тикет.");
            }

            var title = ValidateRequiredText(dto.Title, "Название тикета обязательно.");
            if (title.Length > 300)
            {
                throw new ArgumentException("Название тикета не может превышать 300 символов.");
            }

            var isDraft = ticket.Status == TicketStatus.DRAFT;
            var description = isDraft
                ? (dto.Description?.Trim() ?? string.Empty)
                : ValidateRequiredText(dto.Description, "Описание проблемы обязательно.");

            var steps = isDraft
                ? (dto.StepsToReproduce?.Trim() ?? string.Empty)
                : ValidateRequiredText(dto.StepsToReproduce, "Шаги воспроизведения обязательны.");

            var normalizedDeadline = ValidateDeadline(dto.Deadline, ticket.Deadline);

            var (component, environment, foundInRelease, assignee) = await ValidateSoftwareItemsAsync(
                softwareId,
                dto.ComponentId,
                dto.EnvironmentId,
                dto.FoundInReleaseId,
                dto.AssigneeId,
                ticket.AssigneeId);

            var now = DateTime.UtcNow;
            var historyEntries = new List<TicketHistory>();

            if (!string.Equals(ticket.Title, title, StringComparison.Ordinal))
            {
                historyEntries.Add(CreateHistoryEntry(ticket.Id, tester.Id, "title", ticket.Title, title, now));
                ticket.Title = title;
            }

            if (!string.Equals(ticket.Description, description, StringComparison.Ordinal))
            {
                historyEntries.Add(CreateHistoryEntry(ticket.Id, tester.Id, "description", ticket.Description, description, now));
                ticket.Description = description;
            }

            if (!string.Equals(ticket.StepsToReproduce, steps, StringComparison.Ordinal))
            {
                historyEntries.Add(CreateHistoryEntry(ticket.Id, tester.Id, "steps_to_reproduce", ticket.StepsToReproduce, steps, now));
                ticket.StepsToReproduce = steps;
            }

            if (ticket.ComponentId != component.Id)
            {
                historyEntries.Add(CreateHistoryEntry(ticket.Id, tester.Id, "component", ticket.Component?.Name, component.Name, now));
                ticket.ComponentId = component.Id;
                ticket.Component = component;
            }

            if (ticket.EnvironmentId != environment.Id)
            {
                historyEntries.Add(CreateHistoryEntry(ticket.Id, tester.Id, "environment", ticket.Environment?.Name, environment.Name, now));
                ticket.EnvironmentId = environment.Id;
                ticket.Environment = environment;
            }

            if (ticket.FoundInReleaseId != foundInRelease.Id)
            {
                historyEntries.Add(CreateHistoryEntry(ticket.Id, tester.Id, "found_in_release", ticket.FoundInRelease?.VersionTag, foundInRelease.VersionTag, now));
                ticket.FoundInReleaseId = foundInRelease.Id;
                ticket.FoundInRelease = foundInRelease;
            }

            if (ticket.Priority != dto.Priority)
            {
                historyEntries.Add(CreateHistoryEntry(ticket.Id, tester.Id, "priority", ticket.Priority.ToString(), dto.Priority.ToString(), now));
                ticket.Priority = dto.Priority;
            }

            if (ticket.Deadline != normalizedDeadline)
            {
                historyEntries.Add(CreateHistoryEntry(
                    ticket.Id,
                    tester.Id,
                    "deadline",
                    ticket.Deadline?.ToString("yyyy-MM-dd"),
                    normalizedDeadline?.ToString("yyyy-MM-dd"),
                    now));
                ticket.Deadline = normalizedDeadline;
            }

            if (ticket.AssigneeId != assignee?.Id)
            {
                historyEntries.Add(CreateHistoryEntry(ticket.Id, tester.Id, "assignee", ticket.Assignee?.FullName, assignee?.FullName, now));
                ticket.AssigneeId = assignee?.Id;
                ticket.Assignee = assignee;
                if (!isDraft && assignee != null)
                    await _notifications.StageAsync(ticket, opened: false);
            }

            if (historyEntries.Count > 0)
            {
                ticket.UpdatedAt = now;
                _repository.AddHistoryRange(historyEntries);
                await _repository.SaveChangesAsync();
            }

            await transaction.CommitAsync();
            var updated = await _repository.GetByIdWithDetailsAsync(ticket.Id, softwareId);
            return MapToDetailsDto(updated!);
        }

        private Task LockTicketAsync(Guid ticketId, Guid softwareId)
        {
            return _db.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT 1 FROM \"Tickets\" WHERE \"Id\" = {ticketId} AND \"SoftwareId\" = {softwareId} FOR UPDATE");
        }

        public async Task<bool> DeleteTicketAsync(Guid softwareId, Guid ticketId, Guid currentUserId)
        {
            var tester = await GetRequiredTesterAsync(currentUserId);
            var ticket = await _repository.GetByIdAsync(ticketId, softwareId);
            if (ticket == null)
            {
                return false;
            }

            if (ticket.Status == TicketStatus.DRAFT && ticket.ReporterId != tester.Id)
            {
                return false;
            }

            if (ticket.Status == TicketStatus.IN_PROGRESS || ticket.Status == TicketStatus.CLOSED)
            {
                throw new InvalidOperationException("Нельзя удалить тикет, который находится в работе или уже закрыт.");
            }

            if (await _repository.HasDuplicatesAsync(ticket.Id))
            {
                throw new InvalidOperationException("Нельзя удалить тикет, так как на него ссылаются тикеты-дубликаты.");
            }

            _repository.Remove(ticket);
            await _repository.SaveChangesAsync();
            _attachmentStorage.DeleteTicketFolder(softwareId, ticket.Id);
            return true;
        }

        public async Task<TicketDetailsDto> TakeTicketInWorkAsync(Guid softwareId, Guid ticketId, Guid currentUserId)
        {
            var developer = await GetRequiredDeveloperAsync(currentUserId);
            var ticket = await GetRequiredTicketAsync(ticketId, softwareId, currentUserId);
            await EnsureDeveloperInSoftwareAsync(developer.Id, softwareId);

            if (ticket.Status == TicketStatus.READY_FOR_TEST)
            {
                if (ticket.AssigneeId != developer.Id)
                {
                    throw new UnauthorizedAccessException("Вернуть тикет из проверки в работу может только назначенный разработчик.");
                }
            }
            else if (ticket.Status != TicketStatus.OPEN && ticket.Status != TicketStatus.REOPENED)
            {
                throw new InvalidOperationException("Взять в работу можно только тикет в статусе OPEN, REOPENED или вернуть свой READY_FOR_TEST.");
            }

            var expectedStatus = ticket.Status;
            var expectedAssigneeId = ticket.AssigneeId;
            var now = DateTime.UtcNow;
            var historyEntries = new List<TicketHistory>();

            if (ticket.AssigneeId != developer.Id)
            {
                historyEntries.Add(CreateHistoryEntry(ticket.Id, developer.Id, "assignee", ticket.Assignee?.FullName, developer.FullName, now));
            }

            historyEntries.Add(CreateHistoryEntry(ticket.Id, developer.Id, "status", expectedStatus.ToString(), TicketStatus.IN_PROGRESS.ToString(), now));

            var taken = await _repository.TryTakeTicketInWorkAsync(
                ticket.Id,
                softwareId,
                expectedStatus,
                expectedAssigneeId,
                developer.Id,
                now,
                historyEntries);

            if (!taken)
            {
                throw new InvalidOperationException("Тикет уже был взят в работу или изменён другим пользователем.");
            }

            var updated = await _repository.GetByIdWithDetailsAsync(ticket.Id, softwareId);
            return MapToDetailsDto(updated!);
        }

        public async Task<TicketDetailsDto> SubmitFixAsync(
            Guid softwareId, Guid ticketId, SubmitFixDto dto, Guid currentUserId, CancellationToken ct = default)
        {
            var developer = await GetRequiredDeveloperAsync(currentUserId);
            var ticket = await GetRequiredTicketAsync(ticketId, softwareId, currentUserId);
            await EnsureDeveloperInSoftwareAsync(developer.Id, softwareId);

            if (ticket.Status != TicketStatus.IN_PROGRESS)
            {
                throw new InvalidOperationException("Отправить исправление можно только для тикета в статусе IN_PROGRESS.");
            }

            if (ticket.AssigneeId.HasValue && ticket.AssigneeId.Value != developer.Id)
            {
                throw new UnauthorizedAccessException("Только назначенный разработчик может отправить исправление по этому тикету.");
            }

            var mrUrl = dto.MrCommitUrl?.Trim() ?? string.Empty;
            if (mrUrl.Length > 0 && (!ValidateUrl(mrUrl) || mrUrl.Length > 1000))
            {
                throw new ArgumentException("Указана некорректная ссылка на MR или коммит.");
            }

            var verifiedEnv = await _repository.GetEnvironmentInSoftwareAsync(dto.VerifiedOnEnvId, softwareId);
            if (verifiedEnv == null)
            {
                throw new ArgumentException("Указанное окружение не найдено в текущем проекте.");
            }

            var pull = await _github.ResolveFixAsync(softwareId, currentUserId, mrUrl, dto.GitHubPullRequestNumber, ct);
            var now = DateTime.UtcNow;
            var commentText = string.IsNullOrWhiteSpace(dto.CommentText) ? null : dto.CommentText.Trim();

            var fix = new Fix
            {
                Id = Guid.NewGuid(),
                TicketId = ticket.Id,
                DeveloperId = developer.Id,
                MrCommitUrl = pull.Url,
                GitHubPullRequestAuthorId = pull.AuthorId,
                VerifiedOnEnvId = verifiedEnv.Id,
                CommentText = commentText,
                SubmittedAt = now
            };

            _repository.AddFix(fix);

            if (commentText != null)
            {
                var comment = new Comment
                {
                    Id = Guid.NewGuid(),
                    TicketId = ticket.Id,
                    AuthorId = developer.Id,
                    Text = commentText,
                    CreatedAt = now
                };
                _repository.AddComment(comment);
            }

            var historyEntries = new List<TicketHistory>();
            if (!ticket.AssigneeId.HasValue)
            {
                ticket.AssigneeId = developer.Id;
                ticket.Assignee = developer;
                historyEntries.Add(CreateHistoryEntry(ticket.Id, developer.Id, "assignee", null, developer.FullName, now));
            }

            var oldStatus = ticket.Status.ToString();
            ticket.Status = TicketStatus.READY_FOR_TEST;
            ticket.UpdatedAt = now;
            historyEntries.Add(CreateHistoryEntry(ticket.Id, developer.Id, "status", oldStatus, TicketStatus.READY_FOR_TEST.ToString(), now));

            _repository.AddHistoryRange(historyEntries);
            await _repository.SaveChangesAsync();

            var updated = await _repository.GetByIdWithDetailsAsync(ticket.Id, softwareId);
            return MapToDetailsDto(updated!);
        }

        public async Task<TicketDetailsDto> RejectTicketAsync(Guid softwareId, Guid ticketId, RejectTicketDto dto, Guid currentUserId)
        {
            var developer = await GetRequiredDeveloperAsync(currentUserId);
            var ticket = await GetRequiredTicketAsync(ticketId, softwareId, currentUserId);
            await EnsureDeveloperInSoftwareAsync(developer.Id, softwareId);

            if (ticket.Status != TicketStatus.OPEN &&
                ticket.Status != TicketStatus.IN_PROGRESS &&
                ticket.Status != TicketStatus.REOPENED)
            {
                throw new InvalidOperationException("Отклонить можно только тикет в статусе OPEN, IN_PROGRESS или REOPENED.");
            }

            if (ticket.Status == TicketStatus.IN_PROGRESS &&
                ticket.AssigneeId.HasValue &&
                ticket.AssigneeId.Value != developer.Id)
            {
                throw new UnauthorizedAccessException("Только назначенный разработчик может отклонить тикет, находящийся в работе.");
            }

            var reasonText = ValidateRequiredText(dto.ReasonText, "Текстовое пояснение причины отклонения обязательно.");

            Guid? duplicateOfId = null;
            if (dto.RejectionReason == RejectionReason.DUPLICATE)
            {
                if (!dto.DuplicateOfId.HasValue)
                {
                    throw new ArgumentException("При отклонении с причиной DUPLICATE необходимо указать исходный тикет.");
                }

                if (dto.DuplicateOfId.Value == ticket.Id)
                {
                    throw new ArgumentException("Тикет не может быть дубликатом самого себя.");
                }

                if (!await _repository.NonDraftTicketExistsInSoftwareAsync(dto.DuplicateOfId.Value, softwareId))
                {
                    throw new ArgumentException("Исходный тикет не найден в текущем проекте или является черновиком.");
                }

                duplicateOfId = dto.DuplicateOfId.Value;
            }

            var now = DateTime.UtcNow;
            var oldStatus = ticket.Status.ToString();
            var historyEntries = new List<TicketHistory>();

            if (!ticket.AssigneeId.HasValue)
            {
                ticket.AssigneeId = developer.Id;
                ticket.Assignee = developer;
                historyEntries.Add(CreateHistoryEntry(ticket.Id, developer.Id, "assignee", null, developer.FullName, now));
            }

            ticket.RejectionReason = dto.RejectionReason;
            ticket.StatusReasonText = reasonText;
            ticket.DuplicateOfId = duplicateOfId;
            ticket.Status = TicketStatus.REJECTED;
            ticket.UpdatedAt = now;

            historyEntries.Add(CreateHistoryEntry(
                ticket.Id,
                developer.Id,
                "status",
                oldStatus,
                TicketStatus.REJECTED.ToString(),
                now,
                dto.RejectionReason));

            _repository.AddHistoryRange(historyEntries);
            await _repository.SaveChangesAsync();

            var updated = await _repository.GetByIdWithDetailsAsync(ticket.Id, softwareId);
            return MapToDetailsDto(updated!);
        }

        public async Task<TicketDetailsDto> CloseTicketAsync(Guid softwareId, Guid ticketId, CloseTicketDto dto, Guid currentUserId)
        {
            var tester = await GetRequiredTesterAsync(currentUserId);
            var ticket = await GetRequiredTicketAsync(ticketId, softwareId, currentUserId);

            if (ticket.Status != TicketStatus.READY_FOR_TEST)
            {
                throw new InvalidOperationException("Закрыть с указанием релиза можно только тикет в статусе READY_FOR_TEST.");
            }

            var fixedRelease = await _repository.GetReleaseInSoftwareAsync(dto.FixedInReleaseId, softwareId);
            if (fixedRelease == null)
            {
                throw new ArgumentException("Указанный релиз исправления не найден в текущем проекте.");
            }

            var now = DateTime.UtcNow;
            var historyEntries = new List<TicketHistory>
            {
                CreateHistoryEntry(ticket.Id, tester.Id, "fixed_in_release", ticket.FixedInRelease?.VersionTag, fixedRelease.VersionTag, now),
                CreateHistoryEntry(ticket.Id, tester.Id, "status", TicketStatus.READY_FOR_TEST.ToString(), TicketStatus.CLOSED.ToString(), now)
            };

            ticket.FixedInReleaseId = fixedRelease.Id;
            ticket.FixedInRelease = fixedRelease;
            ticket.Status = TicketStatus.CLOSED;
            ticket.StatusReasonText = null;
            ticket.UpdatedAt = now;

            _repository.AddHistoryRange(historyEntries);
            await _repository.SaveChangesAsync();

            var updated = await _repository.GetByIdWithDetailsAsync(ticket.Id, softwareId);
            return MapToDetailsDto(updated!);
        }

        public async Task<TicketDetailsDto> ReturnToWorkAsync(Guid softwareId, Guid ticketId, TicketReasonDto dto, Guid currentUserId)
        {
            var tester = await GetRequiredTesterAsync(currentUserId);
            var ticket = await GetRequiredTicketAsync(ticketId, softwareId, currentUserId);

            if (ticket.Status != TicketStatus.READY_FOR_TEST)
            {
                throw new InvalidOperationException("Вернуть на доработку можно только тикет в статусе READY_FOR_TEST.");
            }

            var reasonText = ValidateRequiredText(dto.ReasonText, "Необходимо указать причину возврата на доработку.");
            var now = DateTime.UtcNow;

            ticket.Status = TicketStatus.REOPENED;
            ticket.StatusReasonText = reasonText;
            ticket.UpdatedAt = now;

            var history = CreateHistoryEntry(
                ticket.Id,
                tester.Id,
                "status",
                TicketStatus.READY_FOR_TEST.ToString(),
                TicketStatus.REOPENED.ToString(),
                now);

            _repository.AddHistoryRange(new[] { history });
            await _repository.SaveChangesAsync();

            var updated = await _repository.GetByIdWithDetailsAsync(ticket.Id, softwareId);
            return MapToDetailsDto(updated!);
        }

        public async Task<TicketDetailsDto> AcceptRejectionAsync(Guid softwareId, Guid ticketId, Guid currentUserId)
        {
            var tester = await GetRequiredTesterAsync(currentUserId);
            var ticket = await GetRequiredTicketAsync(ticketId, softwareId, currentUserId);

            if (ticket.Status != TicketStatus.REJECTED)
            {
                throw new InvalidOperationException("Принять отклонение можно только для тикета в статусе REJECTED.");
            }

            var now = DateTime.UtcNow;
            ticket.Status = TicketStatus.CLOSED;
            ticket.UpdatedAt = now;

            var history = CreateHistoryEntry(
                ticket.Id,
                tester.Id,
                "status",
                TicketStatus.REJECTED.ToString(),
                TicketStatus.CLOSED.ToString(),
                now,
                ticket.RejectionReason);

            _repository.AddHistoryRange(new[] { history });
            await _repository.SaveChangesAsync();

            var updated = await _repository.GetByIdWithDetailsAsync(ticket.Id, softwareId);
            return MapToDetailsDto(updated!);
        }

        public async Task<TicketDetailsDto> ReopenTicketAsync(Guid softwareId, Guid ticketId, TicketReasonDto dto, Guid currentUserId)
        {
            var tester = await GetRequiredTesterAsync(currentUserId);
            var ticket = await GetRequiredTicketAsync(ticketId, softwareId, currentUserId);

            if (ticket.Status != TicketStatus.REJECTED && ticket.Status != TicketStatus.CLOSED)
            {
                throw new InvalidOperationException("Переоткрыть можно только тикет в статусе REJECTED или CLOSED.");
            }

            var reasonText = ValidateRequiredText(dto.ReasonText, "Необходимо указать причину переоткрытия тикета.");
            var now = DateTime.UtcNow;
            var oldStatus = ticket.Status.ToString();

            ticket.Status = TicketStatus.REOPENED;
            ticket.StatusReasonText = reasonText;
            ticket.RejectionReason = null;
            ticket.DuplicateOfId = null;
            ticket.DuplicateOf = null;
            ticket.FixedInReleaseId = null;
            ticket.FixedInRelease = null;
            ticket.UpdatedAt = now;

            var history = CreateHistoryEntry(
                ticket.Id,
                tester.Id,
                "status",
                oldStatus,
                TicketStatus.REOPENED.ToString(),
                now);

            _repository.AddHistoryRange(new[] { history });
            await _repository.SaveChangesAsync();

            var updated = await _repository.GetByIdWithDetailsAsync(ticket.Id, softwareId);
            return MapToDetailsDto(updated!);
        }

        private async Task EnsureSoftwareExistsAsync(Guid softwareId)
        {
            if (!await _repository.SoftwareExistsAsync(softwareId))
            {
                throw new KeyNotFoundException("Программное обеспечение не найдено.");
            }
        }

        private async Task EnsureActiveUserAsync(Guid userId)
        {
            var member = await _repository.GetUserByIdAsync(userId);
            if (member == null || !member.IsActive)
            {
                throw new UnauthorizedAccessException("Пользователь не найден или деактивирован.");
            }
        }

        private async Task EnsureDeveloperInSoftwareAsync(Guid developerId, Guid softwareId)
        {
            if (await _repository.GetDeveloperInSoftwareAsync(developerId, softwareId) == null)
            {
                throw new UnauthorizedAccessException("Действие доступно только разработчику, назначенному на данный проект.");
            }
        }

        private async Task<User> GetRequiredTesterAsync(Guid userId)
        {
            var member = await _repository.GetUserByIdAsync(userId);
            if (member == null || !member.IsActive)
            {
                throw new UnauthorizedAccessException("Пользователь не найден или деактивирован.");
            }

            if (member.Role != UserRole.Tester)
            {
                throw new UnauthorizedAccessException("Действие доступно только тестировщику.");
            }

            return member;
        }

        private async Task<User> GetRequiredDeveloperAsync(Guid userId)
        {
            var member = await _repository.GetUserByIdAsync(userId);
            if (member == null || !member.IsActive)
            {
                throw new UnauthorizedAccessException("Пользователь не найден или деактивирован.");
            }

            if (member.Role != UserRole.Developer)
            {
                throw new UnauthorizedAccessException("Действие доступно только разработчику.");
            }

            return member;
        }

        private async Task<Ticket> GetRequiredTicketAsync(Guid ticketId, Guid softwareId, Guid? currentUserId = null)
        {
            var ticket = await _repository.GetByIdWithDetailsAsync(ticketId, softwareId);
            if (ticket == null || (currentUserId.HasValue && ticket.Status == TicketStatus.DRAFT && ticket.ReporterId != currentUserId.Value))
            {
                throw new KeyNotFoundException("Тикет не найден в выбранном проекте.");
            }

            return ticket;
        }

        private async Task<(Component Component, Models.Environment Environment, Release Release, User? Assignee)> ValidateSoftwareItemsAsync(
            Guid softwareId,
            Guid componentId,
            Guid environmentId,
            Guid releaseId,
            Guid? assigneeId,
            Guid? existingAssigneeId = null)
        {
            var component = await _repository.GetComponentInSoftwareAsync(componentId, softwareId);
            if (component == null)
            {
                throw new ArgumentException("Указанный компонент не найден в текущем проекте.");
            }

            var environment = await _repository.GetEnvironmentInSoftwareAsync(environmentId, softwareId);
            if (environment == null)
            {
                throw new ArgumentException("Указанное окружение не найдено в текущем проекте.");
            }

            var release = await _repository.GetReleaseInSoftwareAsync(releaseId, softwareId);
            if (release == null)
            {
                throw new ArgumentException("Указанный релиз не найден в текущем проекте.");
            }

            User? assignee = null;
            if (assigneeId.HasValue)
            {
                if (existingAssigneeId.HasValue && assigneeId.Value == existingAssigneeId.Value)
                {
                    var member = await _repository.GetUserByIdAsync(assigneeId.Value);
                    if (member is { Role: UserRole.Developer, IsActive: true })
                    {
                        assignee = member;
                    }
                }
                else
                {
                    assignee = await _repository.GetDeveloperInSoftwareAsync(assigneeId.Value, softwareId);
                }

                if (assignee == null)
                {
                    throw new ArgumentException("Указанный разработчик не найден, деактивирован или не прикреплён к проекту.");
                }
            }

            return (component, environment, release, assignee);
        }

        private static string ValidateRequiredText(string? value, string errorMessage)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                throw new ArgumentException(errorMessage);
            }

            return value.Trim();
        }

        private static DateTime? ValidateDeadline(DateTime? newDeadline, DateTime? existingDeadline)
        {
            var normalized = NormalizeUtc(newDeadline);
            if (normalized.HasValue && normalized != existingDeadline && normalized.Value.Date < DateTime.UtcNow.Date)
            {
                throw new ArgumentException("Дедлайн не может быть в прошлом.");
            }

            return normalized;
        }

        private static DateTime? NormalizeUtc(DateTime? value)
        {
            if (!value.HasValue)
            {
                return null;
            }

            return value.Value.Kind switch
            {
                DateTimeKind.Utc => value.Value,
                DateTimeKind.Local => value.Value.ToUniversalTime(),
                _ => DateTime.SpecifyKind(value.Value, DateTimeKind.Utc)
            };
        }

        private static bool ValidateUrl(string url)
        {
            return Uri.TryCreate(url, UriKind.Absolute, out var uri) &&
                   (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);
        }

        private static TicketHistory CreateHistoryEntry(
            Guid ticketId,
            Guid changedById,
            string fieldChanged,
            string? oldValue,
            string? newValue,
            DateTime changedAt,
            RejectionReason? rejectionReason = null)
        {
            return new TicketHistory
            {
                Id = Guid.NewGuid(),
                TicketId = ticketId,
                ChangedById = changedById,
                FieldChanged = fieldChanged,
                OldValue = oldValue,
                NewValue = newValue,
                RejectionReason = rejectionReason,
                ChangedAt = changedAt
            };
        }

        private static string FormatLogEntry(TicketHistory entry)
        {
            var actor = entry.ChangedBy?.FullName ?? "Система";
            var oldPart = string.IsNullOrEmpty(entry.OldValue) ? "—" : entry.OldValue;
            var newPart = string.IsNullOrEmpty(entry.NewValue) ? "—" : entry.NewValue;
            var reasonPart = entry.RejectionReason.HasValue ? $" ({entry.RejectionReason.Value})" : string.Empty;
            return $"[{entry.ChangedAt:dd.MM.yyyy HH:mm}] {actor}: {entry.FieldChanged}: {oldPart} -> {newPart}{reasonPart}";
        }

        private static TicketDetailsDto MapToDetailsDto(Ticket ticket)
        {
            return new TicketDetailsDto
            {
                Id = ticket.Id,
                Title = ticket.Title,
                Description = ticket.Description,
                StepsToReproduce = ticket.StepsToReproduce,
                Status = ticket.Status,
                Priority = ticket.Priority,
                Deadline = ticket.Deadline,
                RejectionReason = ticket.RejectionReason,
                StatusReasonText = ticket.StatusReasonText,
                CreatedAt = ticket.CreatedAt,
                UpdatedAt = ticket.UpdatedAt,
                SoftwareId = ticket.SoftwareId,
                SoftwareName = ticket.Software?.Name ?? string.Empty,
                ComponentId = ticket.ComponentId,
                ComponentName = ticket.Component?.Name ?? string.Empty,
                EnvironmentId = ticket.EnvironmentId,
                EnvironmentName = ticket.Environment?.Name ?? string.Empty,
                FoundInReleaseId = ticket.FoundInReleaseId,
                FoundInReleaseTag = ticket.FoundInRelease?.VersionTag ?? string.Empty,
                FixedInReleaseId = ticket.FixedInReleaseId,
                FixedInReleaseTag = ticket.FixedInRelease?.VersionTag,
                ReporterId = ticket.ReporterId,
                ReporterName = ticket.Reporter?.FullName ?? string.Empty,
                AssigneeId = ticket.AssigneeId,
                AssigneeName = ticket.Assignee?.FullName,
                DuplicateOfId = ticket.DuplicateOfId,
                DuplicateOfTitle = ticket.DuplicateOf?.Title,
                Fixes = ticket.Fixes
                    .OrderByDescending(f => f.SubmittedAt)
                    .Select(f => new FixDto
                    {
                        Id = f.Id,
                        TicketId = f.TicketId,
                        DeveloperId = f.DeveloperId,
                        DeveloperName = f.Developer?.FullName ?? string.Empty,
                        MrCommitUrl = f.MrCommitUrl,
                        VerifiedOnEnvId = f.VerifiedOnEnvId,
                        VerifiedOnEnvName = f.VerifiedOn?.Name ?? string.Empty,
                        CommentText = f.CommentText,
                        SubmittedAt = f.SubmittedAt
                    })
                    .ToList(),
                Comments = ticket.Comments
                    .OrderBy(c => c.CreatedAt)
                    .Select(c => new CommentDto
                    {
                        Id = c.Id,
                        TicketId = c.TicketId,
                        AuthorId = c.AuthorId,
                        AuthorName = c.Author?.FullName ?? string.Empty,
                        AuthorRole = c.Author?.Role.ToString() ?? string.Empty,
                        Text = c.Text,
                        Reactions = new Dictionary<string, int>(c.Reactions),
                        CreatedAt = c.CreatedAt,
                        UpdatedAt = c.UpdatedAt
                    })
                    .ToList(),
                Attachments = ticket.Attachments
                    .OrderByDescending(a => a.UploadedAt)
                    .Select(a => new AttachmentDto
                    {
                        Id = a.Id,
                        TicketId = a.TicketId,
                        FileName = a.FileName,
                        FileSize = a.FileSize,
                        StorageUrl = a.StorageUrl,
                        UploadedById = a.UploadedById,
                        UploadedByName = a.UploadedBy?.FullName,
                        UploadedAt = a.UploadedAt
                    })
                    .ToList(),
                History = ticket.History
                    .OrderByDescending(h => h.ChangedAt)
                    .Select(h => new TicketHistoryDto
                    {
                        Id = h.Id,
                        TicketId = h.TicketId,
                        ChangedById = h.ChangedById,
                        ChangedByName = h.ChangedBy?.FullName,
                        FieldChanged = h.FieldChanged,
                        OldValue = h.OldValue,
                        NewValue = h.NewValue,
                        RejectionReason = h.RejectionReason,
                        ChangedAt = h.ChangedAt,
                        FormattedEntry = FormatLogEntry(h)
                    })
                    .ToList()
            };
        }
    }
}
