using server.DTOs;

namespace server.Services
{
    public interface ISoftwareService
    {
        Task<SoftwareDto> CreateSoftwareAsync(CreateSoftwareDto dto, Guid currentUserId, CancellationToken ct = default);
        Task DeleteSoftwareAsync(Guid softwareId, Guid currentUserId);
        Task DeleteProjectItemAsync(Guid softwareId, string section, Guid itemId, Guid currentUserId);
        Task<SoftwareDetailsDto?> GetSoftwareByIdAsync(Guid softwareId, Guid currentUserId, CancellationToken ct = default);
        Task<List<SoftwareDto>> GetSoftwaresAsync(bool myOnly, Guid currentUserId, string? search = null, CancellationToken ct = default);
        Task<List<UserDto>> GetActiveDevelopersAsync(Guid currentUserId, CancellationToken ct = default);
        Task<bool> AddToMyListAsync(Guid softwareId, Guid currentUserId);
        Task<SoftwareParamsDto?> GetSoftwareParamsAsync(Guid softwareId);
        Task<ComponentDto> AddComponentAsync(Guid softwareId, CreateNamedItemDto dto, Guid currentUserId);
        Task<ReleaseDto> AddReleaseAsync(Guid softwareId, CreateReleaseDto dto, Guid currentUserId);
        Task<EnvironmentDto> AddEnvironmentAsync(Guid softwareId, CreateNamedItemDto dto, Guid currentUserId);
        Task<ReleaseDto> ToggleReleaseStatusAsync(Guid softwareId, Guid releaseId, Guid currentUserId);
        Task<List<UserDto>> UpdateDevelopersAsync(Guid softwareId, UpdateSoftwareDevelopersDto dto, Guid currentUserId);
    }
}
