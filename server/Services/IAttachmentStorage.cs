using Microsoft.AspNetCore.Http;

namespace server.Services
{
    public interface IAttachmentStorage
    {
        Task SaveFileAsync(Guid softwareId, Guid ticketId, Guid attachmentId, string extension, IFormFile file);
        Stream? OpenRead(Guid softwareId, Guid ticketId, Guid attachmentId, string extension);
        void DeleteFile(Guid softwareId, Guid ticketId, Guid attachmentId, string extension);
        void DeleteTicketFolder(Guid softwareId, Guid ticketId);
        void DeleteSoftwareFolder(Guid softwareId);
    }
}
