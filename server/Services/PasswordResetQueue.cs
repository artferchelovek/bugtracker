using System.Threading.Channels;

namespace server.Services
{
    public class PasswordResetQueue : BackgroundService
    {
        private readonly Channel<string> _requests = Channel.CreateBounded<string>(100);
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly ILogger<PasswordResetQueue> _logger;

        public PasswordResetQueue(IServiceScopeFactory scopeFactory, ILogger<PasswordResetQueue> logger)
        {
            _scopeFactory = scopeFactory;
            _logger = logger;
        }

        public bool TryEnqueue(string email) => _requests.Writer.TryWrite(email);

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            await foreach (var email in _requests.Reader.ReadAllAsync(stoppingToken))
            {
                try
                {
                    await using var scope = _scopeFactory.CreateAsyncScope();
                    var service = scope.ServiceProvider.GetRequiredService<EmailAccountService>();
                    await service.SendPasswordResetAsync(email, stoppingToken);
                }
                catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
                {
                    _logger.LogWarning("Не удалось обработать запрос сброса пароля. Тип ошибки: {ErrorType}.",
                        ex.GetType().Name);
                }
            }
        }
    }
}
