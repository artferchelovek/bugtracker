using Microsoft.AspNetCore.Http;
using server.DTOs;
using server.Models;
using server.Models.Enums;
using server.Repositories;

namespace server.Services
{
    public class AttachmentService : IAttachmentService
    {
        private const long MaxFileSizeBytes = 25L * 1024 * 1024;

        private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
        {
            ".log",
            ".txt",
            ".har",
            ".png",
            ".jpg",
            ".jpeg"
        };

        private readonly IAttachmentRepository _repository;
        private readonly IAttachmentStorage _storage;

        public AttachmentService(IAttachmentRepository repository, IAttachmentStorage storage)
        {
            _repository = repository;
            _storage = storage;
        }

        public async Task<List<AttachmentDto>> GetAttachmentsAsync(Guid softwareId, Guid ticketId, Guid currentUserId)
        {
            await GetRequiredActiveMemberAsync(currentUserId);
            var ticket = await _repository.GetTicketInSoftwareAsync(ticketId, softwareId);
            if (ticket == null || (ticket.Status == TicketStatus.DRAFT && ticket.ReporterId != currentUserId))
            {
                throw new KeyNotFoundException("Тикет не найден в выбранном проекте.");
            }

            var attachments = await _repository.GetByTicketIdAsync(ticketId, softwareId);
            return attachments.Select(a => ToDto(a, a.UploadedBy)).ToList();
        }

        public async Task<List<AttachmentDto>> UploadAttachmentsAsync(
            Guid softwareId,
            Guid ticketId,
            IReadOnlyCollection<IFormFile> files,
            Guid currentUserId)
        {
            var member = await GetRequiredActiveMemberAsync(currentUserId);
            var ticket = await _repository.GetTicketInSoftwareAsync(ticketId, softwareId);
            if (ticket == null || (ticket.Status == TicketStatus.DRAFT && ticket.ReporterId != currentUserId))
            {
                throw new KeyNotFoundException("Тикет не найден в выбранном проекте.");
            }

            if (ticket.Status == TicketStatus.CLOSED)
            {
                throw new InvalidOperationException("Нельзя прикреплять файлы к закрытому тикету.");
            }

            if (files == null || files.Count == 0)
            {
                throw new ArgumentException("Не выбрано ни одного файла для загрузки.");
            }

            var prepared = new List<(IFormFile File, string FileName, string Extension)>();
            foreach (var file in files)
            {
                if (file.Length <= 0)
                {
                    throw new ArgumentException($"Файл '{file.FileName}' пуст.");
                }

                if (file.Length > MaxFileSizeBytes)
                {
                    throw new ArgumentException($"Файл '{file.FileName}' превышает максимальный размер 25 МБ.");
                }

                var safeFileName = Path.GetFileName(file.FileName ?? string.Empty).Trim();
                if (string.IsNullOrWhiteSpace(safeFileName))
                {
                    throw new ArgumentException("Имя файла обязательно.");
                }

                if (safeFileName.Length > 300)
                {
                    throw new ArgumentException($"Имя файла '{safeFileName}' превышает допустимую длину в 300 символов.");
                }

                var extension = Path.GetExtension(safeFileName).ToLowerInvariant();
                if (string.IsNullOrEmpty(extension) || !AllowedExtensions.Contains(extension))
                {
                    throw new ArgumentException($"Формат файла '{safeFileName}' не поддерживается. Разрешены: .log, .txt, .har, .png, .jpg, .jpeg.");
                }

                prepared.Add((file, safeFileName, extension));
            }

            var savedFiles = new List<(Guid AttachmentId, string Extension)>();
            var entities = new List<Attachment>();
            var now = DateTime.UtcNow;

            try
            {
                foreach (var item in prepared)
                {
                    var attachmentId = Guid.NewGuid();
                    await _storage.SaveFileAsync(softwareId, ticket.Id, attachmentId, item.Extension, item.File);
                    savedFiles.Add((attachmentId, item.Extension));

                    entities.Add(new Attachment
                    {
                        Id = attachmentId,
                        TicketId = ticket.Id,
                        FileName = item.FileName,
                        FileSize = item.File.Length,
                        StorageUrl = $"/api/software/{softwareId}/tickets/{ticket.Id}/attachments/{attachmentId}",
                        UploadedById = member.Id,
                        UploadedBy = member,
                        UploadedAt = now
                    });
                }

                _repository.AddRange(entities);
                await _repository.SaveChangesAsync();
            }
            catch
            {
                foreach (var saved in savedFiles)
                {
                    _storage.DeleteFile(softwareId, ticket.Id, saved.AttachmentId, saved.Extension);
                }

                throw;
            }

            return entities.Select(a => ToDto(a, member)).ToList();
        }

        public async Task<AttachmentDownloadResult?> DownloadAttachmentAsync(
            Guid softwareId,
            Guid ticketId,
            Guid attachmentId,
            Guid currentUserId)
        {
            await GetRequiredActiveMemberAsync(currentUserId);
            var attachment = await _repository.GetByIdInTicketAsync(attachmentId, ticketId, softwareId);
            if (attachment == null || (attachment.Ticket != null && attachment.Ticket.Status == TicketStatus.DRAFT && attachment.Ticket.ReporterId != currentUserId))
            {
                return null;
            }

            var extension = Path.GetExtension(attachment.FileName).ToLowerInvariant();
            var stream = _storage.OpenRead(softwareId, ticketId, attachment.Id, extension);
            if (stream == null)
            {
                return null;
            }

            return new AttachmentDownloadResult
            {
                Content = stream,
                ContentType = GetContentType(extension),
                FileName = attachment.FileName
            };
        }

        public async Task<bool> DeleteAttachmentAsync(
            Guid softwareId,
            Guid ticketId,
            Guid attachmentId,
            Guid currentUserId)
        {
            var member = await GetRequiredActiveMemberAsync(currentUserId);
            var attachment = await _repository.GetByIdInTicketAsync(attachmentId, ticketId, softwareId);
            if (attachment == null || (attachment.Ticket != null && attachment.Ticket.Status == TicketStatus.DRAFT && attachment.Ticket.ReporterId != currentUserId))
            {
                return false;
            }

            if (attachment.Ticket != null && attachment.Ticket.Status == TicketStatus.CLOSED)
            {
                throw new InvalidOperationException("Нельзя удалять вложения у закрытого тикета.");
            }

            if (attachment.UploadedById != member.Id && member is not Tester)
            {
                throw new UnauthorizedAccessException("Удалить вложение может только автор загрузки или тестировщик.");
            }

            var extension = Path.GetExtension(attachment.FileName).ToLowerInvariant();
            _repository.Remove(attachment);
            await _repository.SaveChangesAsync();
            _storage.DeleteFile(softwareId, ticketId, attachment.Id, extension);

            return true;
        }

        private async Task<TeamMember> GetRequiredActiveMemberAsync(Guid userId)
        {
            var member = await _repository.GetTeamMemberByIdAsync(userId);
            if (member == null || !member.IsActive)
            {
                throw new UnauthorizedAccessException("Пользователь не найден или деактивирован.");
            }

            return member;
        }

        private static string GetContentType(string extension)
        {
            return extension switch
            {
                ".log" => "text/plain; charset=utf-8",
                ".txt" => "text/plain; charset=utf-8",
                ".har" => "application/json",
                ".png" => "image/png",
                ".jpg" => "image/jpeg",
                ".jpeg" => "image/jpeg",
                _ => "application/octet-stream"
            };
        }

        private static AttachmentDto ToDto(Attachment attachment, TeamMember? uploader)
        {
            return new AttachmentDto
            {
                Id = attachment.Id,
                TicketId = attachment.TicketId,
                FileName = attachment.FileName,
                FileSize = attachment.FileSize,
                StorageUrl = attachment.StorageUrl,
                UploadedById = attachment.UploadedById,
                UploadedByName = uploader?.FullName,
                UploadedAt = attachment.UploadedAt
            };
        }
    }
}
