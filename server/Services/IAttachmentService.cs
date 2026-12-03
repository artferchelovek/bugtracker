using Microsoft.AspNetCore.Http;
using server.DTOs;

namespace server.Services
{
    public interface IAttachmentService
    {
        Task<List<AttachmentDto>> GetAttachmentsAsync(Guid softwareId, Guid ticketId, Guid currentUserId);
        Task<List<AttachmentDto>> UploadAttachmentsAsync(Guid softwareId, Guid ticketId, IReadOnlyCollection<IFormFile> files, Guid currentUserId);
        Task<AttachmentDownloadResult?> DownloadAttachmentAsync(Guid softwareId, Guid ticketId, Guid attachmentId, Guid currentUserId);
        Task<bool> DeleteAttachmentAsync(Guid softwareId, Guid ticketId, Guid attachmentId, Guid currentUserId);
    }
}
