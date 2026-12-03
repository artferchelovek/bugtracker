using Microsoft.AspNetCore.Http;

namespace server.DTOs
{
    public class UploadAttachmentsDto
    {
        public List<IFormFile> Files { get; set; } = new();
    }

    public class AttachmentDownloadResult
    {
        public Stream Content { get; set; } = Stream.Null;
        public string ContentType { get; set; } = "application/octet-stream";
        public string FileName { get; set; } = string.Empty;
    }
}
