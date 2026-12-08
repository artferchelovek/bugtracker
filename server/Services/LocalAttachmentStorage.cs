using Microsoft.AspNetCore.Http;

namespace server.Services
{
    public class LocalAttachmentStorage : IAttachmentStorage
    {
        private readonly string _rootPath;

        public LocalAttachmentStorage(IConfiguration configuration, IHostEnvironment environment)
        {
            var configuredPath = configuration["Storage:AttachmentsPath"];
            _rootPath = string.IsNullOrWhiteSpace(configuredPath)
                ? Path.Combine(environment.ContentRootPath, "storage", "attachments")
                : configuredPath;
        }

        public async Task SaveFileAsync(Guid softwareId, Guid ticketId, Guid attachmentId, string extension, IFormFile file)
        {
            var filePath = GetFilePath(softwareId, ticketId, attachmentId, extension);
            var directory = Path.GetDirectoryName(filePath)!;
            Directory.CreateDirectory(directory);

            await using var stream = new FileStream(filePath, FileMode.Create, FileAccess.Write, FileShare.None);
            await file.CopyToAsync(stream);
        }

        public Stream? OpenRead(Guid softwareId, Guid ticketId, Guid attachmentId, string extension)
        {
            var filePath = GetFilePath(softwareId, ticketId, attachmentId, extension);
            if (!File.Exists(filePath))
            {
                return null;
            }

            return new FileStream(filePath, FileMode.Open, FileAccess.Read, FileShare.Read);
        }

        public void DeleteFile(Guid softwareId, Guid ticketId, Guid attachmentId, string extension)
        {
            var filePath = GetFilePath(softwareId, ticketId, attachmentId, extension);
            if (File.Exists(filePath))
            {
                File.Delete(filePath);
            }
        }

        public void DeleteTicketFolder(Guid softwareId, Guid ticketId)
        {
            var folderPath = Path.Combine(_rootPath, softwareId.ToString(), ticketId.ToString());
            if (Directory.Exists(folderPath))
            {
                Directory.Delete(folderPath, recursive: true);
            }
        }

        public void DeleteSoftwareFolder(Guid softwareId)
        {
            var folderPath = Path.Combine(_rootPath, softwareId.ToString());
            if (Directory.Exists(folderPath))
            {
                Directory.Delete(folderPath, recursive: true);
            }
        }

        private string GetFilePath(Guid softwareId, Guid ticketId, Guid attachmentId, string extension)
        {
            return Path.Combine(_rootPath, softwareId.ToString(), ticketId.ToString(), $"{attachmentId}{extension}");
        }
    }
}
