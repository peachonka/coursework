
using Microsoft.AspNetCore.Authorization;
using BudgetApi.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using BudgetApi.Models;
using BudgetApi.Data;

namespace BudgetApi.Controllers
{
    [ApiController]
    [Route("api/families")]
    [Authorize]
    public class FamilyController : ControllerBase
    {
        private readonly IFamilyService _familyService;
        private readonly IUserService _userService;
        private readonly INotificationService _notificationService;
        private readonly AppDbContext _context;

        public FamilyController(
            IFamilyService familyService,
            IUserService userService,
            INotificationService notificationService,
            AppDbContext context)
        {
            _familyService = familyService;
            _userService = userService;
            _notificationService = notificationService;
            _context = context;
        }

        private string? CurrentUserId =>
            User.FindFirstValue(ClaimTypes.NameIdentifier);

        [HttpPost("create")]
        public async Task<IActionResult> CreateFamily(
            [FromBody] CreateFamilyRequest request)
        {
            var userId = CurrentUserId;
            if (userId == null) return Unauthorized();

            try
            {
                var existingMembership = await _context.FamilyMembers
                    .AnyAsync(m => m.UserId == userId);

                if (existingMembership)
                    return BadRequest("Вы уже состоите в семье.");

                var family = await _familyService.CreateFamily(
                    userId,
                    request.Name,
                    request.RelationshipType,
                    request.IncomeTypes);

                return Ok(new
                {
                    family.Id,
                    family.CreatorId
                });
            }
            catch (Exception ex)
            {
                return BadRequest(ex.Message);
            }
        }

        [HttpPost("request-join")]
        public async Task<IActionResult> RequestToJoinFamily(
            [FromBody] JoinFamilyRequestDto requestDto)
        {
            var currentUserId = CurrentUserId;
            if (currentUserId == null) return Unauthorized();

            var currentUser = await _userService.GetUserById(currentUserId);
            if (currentUser == null) return Unauthorized();

            var alreadyMember = await _context.FamilyMembers
                .AnyAsync(m => m.UserId == currentUserId);

            if (alreadyMember)
                return BadRequest("Вы уже состоите в семье.");

            var creator = await _userService.GetUserByEmail(
                requestDto.CreatorEmail);

            if (creator == null)
                return NotFound("Пользователь не найден.");

            if (creator.Id == currentUserId)
                return BadRequest("Нельзя отправить заявку самому себе.");

            var family = await _context.Families
                .FirstOrDefaultAsync(f => f.CreatorId == creator.Id);

            if (family == null)
                return BadRequest("Пользователь ещё не создал семью.");

            var existingRequest = await _context.JoinFamilyRequests
                .AnyAsync(r =>
                    r.UserId == currentUserId &&
                    r.FamilyId == family.Id &&
                    r.Status == "pending");

            if (existingRequest)
                return BadRequest("Заявка уже отправлена.");

            var request = new JoinFamilyRequest
            {
                Id = Guid.NewGuid().ToString(),
                UserId = currentUserId,
                CreatorEmail = creator.Email,
                FamilyId = family.Id,
                Message = requestDto.Message,
                Status = "pending",
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };

            _context.JoinFamilyRequests.Add(request);
            await _context.SaveChangesAsync();

            await _notificationService.SendJoinRequestAsync(
                currentUser.Email,
                creator.Email,
                requestDto.Message ?? "I want to join your family");

            return Ok(new
            {
                Message = "Join request sent to family creator",
                RequestId = request.Id,
                Creator = creator.Email,
                User = currentUser.Email
            });
        }

        [HttpGet("current")]
        public async Task<IActionResult> GetCurrentFamily()
        {
            var userId = CurrentUserId;
            if (userId == null) return Unauthorized();

            var family = await _context.Families
                .FirstOrDefaultAsync(f =>
                    f.FamilyMembers.Any(m => m.UserId == userId));

            return family == null
                ? Ok(new { hasFamily = false, message = "User is not linked to any family" })
                : Ok(new { hasFamily = true, family });
        }

        [HttpGet("requests/incoming")]
        public async Task<ActionResult<IEnumerable<JoinFamilyRequest>>>
            GetIncomingRequests()
        {
            var userId = CurrentUserId;
            if (userId == null) return Unauthorized();

            var requests = await _context.JoinFamilyRequests
                .Where(r =>
                    r.Family != null &&
                    r.Family.CreatorId == userId &&
                    r.Status == "pending")
                .Include(r => r.User)
                .ToListAsync();

            return Ok(requests);
        }

        [HttpPost("requests/{id}/accept")]
        public async Task<IActionResult> AcceptRequest(
            string id,
            [FromQuery] string memberId)
        {
            var userId = CurrentUserId;
            if (userId == null) return Unauthorized();

            var request = await _context.JoinFamilyRequests
                .Include(r => r.Family)
                .FirstOrDefaultAsync(r =>
                    r.Id == id &&
                    r.Family != null &&
                    r.Family.CreatorId == userId);

            if (request == null) return NotFound();

            if (request.Status != "pending")
                return BadRequest("Заявка уже обработана.");

            var member = await _context.FamilyMembers.FirstOrDefaultAsync(
                m => m.Id == memberId && m.FamilyId == request.FamilyId);

            if (member == null)
                return BadRequest("Участник не принадлежит этой семье.");

            if (!string.IsNullOrEmpty(member.UserId))
                return BadRequest("Этот участник уже связан с пользователем.");

            var user = await _userService.GetUserById(request.UserId);
            if (user == null) return NotFound("Пользователь не найден.");

            var alreadyLinked = await _context.FamilyMembers
                .AnyAsync(m => m.UserId == user.Id);

            if (alreadyLinked)
                return BadRequest("Пользователь уже состоит в семье.");

            member.UserId = user.Id;
            request.Status = "accepted";
            request.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();

            return Ok(new { Message = "Заявка принята" });
        }

        [HttpPost("requests/{id}/reject")]
        public async Task<IActionResult> RejectRequest(string id)
        {
            var userId = CurrentUserId;
            if (userId == null) return Unauthorized();

            var request = await _context.JoinFamilyRequests
                .Include(r => r.Family)
                .FirstOrDefaultAsync(r =>
                    r.Id == id &&
                    r.Family != null &&
                    r.Family.CreatorId == userId);

            if (request == null) return NotFound();

            if (request.Status != "pending")
                return BadRequest("Заявка уже обработана.");

            request.Status = "rejected";
            request.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();

            return Ok(new { Message = "Заявка отклонена" });
        }
    }
}

public class JoinFamilyRequestDto
{
    public string CreatorEmail { get; set; } = null!;
    public string? Message { get; set; }
}
