
using BudgetApi.Models;
using BudgetApi.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.ComponentModel.DataAnnotations;

namespace BudgetApi.Controllers
{
    [ApiController]
    [Route("api/familymembers")]
    [Authorize]
    public class FamilyMembersController : ControllerBase
    {
        private readonly AppDbContext _context;

        public FamilyMembersController(AppDbContext context)
        {
            _context = context;
        }

        private string? CurrentUserId =>
            User.FindFirstValue(ClaimTypes.NameIdentifier);

        private Task<string?> GetCurrentFamilyId()
        {
            var userId = CurrentUserId;

            return _context.FamilyMembers
                .Where(m => m.UserId == userId)
                .Select(m => (string?)m.FamilyId)
                .FirstOrDefaultAsync();
        }

        private Task<bool> IsFamilyOwner(string familyId)
        {
            var userId = CurrentUserId;

            return _context.Families.AnyAsync(
                f => f.Id == familyId && f.CreatorId == userId);
        }

        [HttpGet("current")]
        public async Task<IActionResult> GetCurrentMember()
        {
            var userId = CurrentUserId;
            if (userId == null) return Unauthorized();

            var member = await _context.FamilyMembers
                .FirstOrDefaultAsync(m => m.UserId == userId);

            return member == null
                ? Ok(new { isMember = false, message = "User is not linked to any member" })
                : Ok(new { isMember = true, member });
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<FamilyMember>>> GetFamilyMembers(
            [FromQuery] string familyId)
        {
            var currentFamilyId = await GetCurrentFamilyId();

            if (currentFamilyId == null || currentFamilyId != familyId)
                return Forbid();

            var members = await _context.FamilyMembers
                .Where(m => m.FamilyId == currentFamilyId)
                .ToListAsync();

            return Ok(members);
        }

        [HttpPost]
        public async Task<ActionResult<FamilyMember>> PostFamilyMember(
            [FromBody] FamilyMemberDto dto)
        {
            if (string.IsNullOrWhiteSpace(dto.Name) ||
                string.IsNullOrWhiteSpace(dto.RelationshipType) ||
                string.IsNullOrWhiteSpace(dto.FamilyId))
                return BadRequest("Необходимо указать имя, родство и семью.");

            if (!await IsFamilyOwner(dto.FamilyId))
                return Forbid();

            // UserId нельзя назначать из тела запроса.
            // Привязка пользователя выполняется через принятие заявки.
            var member = new FamilyMember
            {
                Name = dto.Name,
                RelationshipType = dto.RelationshipType,
                IncomeTypes = dto.IncomeTypes ?? new List<string>(),
                UserId = null,
                FamilyId = dto.FamilyId,
                Role = "member"
            };

            _context.FamilyMembers.Add(member);
            await _context.SaveChangesAsync();

            return Ok(member);
        }

        [HttpPut]
        public async Task<IActionResult> UpdateFamilyMember(
            [FromQuery] string memberId,
            [FromBody] FamilyMemberDto dto)
        {
            var currentFamilyId = await GetCurrentFamilyId();
            if (currentFamilyId == null) return Forbid();

            if (!await IsFamilyOwner(currentFamilyId))
                return Forbid();

            var member = await _context.FamilyMembers.FirstOrDefaultAsync(
                m => m.Id == memberId && m.FamilyId == currentFamilyId);

            if (member == null) return NotFound();

            if (dto.Name != null)
                member.Name = dto.Name;

            if (dto.RelationshipType != null)
                member.RelationshipType = dto.RelationshipType;

            if (dto.IncomeTypes != null)
                member.IncomeTypes = dto.IncomeTypes;

            // FamilyId, UserId и Role через этот метод не меняются.

            await _context.SaveChangesAsync();

            return Ok(new { Message = "Член семьи обновлен" });
        }

        [HttpDelete]
        public async Task<IActionResult> DeleteFamilyMember(
            [FromQuery] string memberId)
        {
            var currentFamilyId = await GetCurrentFamilyId();
            if (currentFamilyId == null) return Forbid();

            if (!await IsFamilyOwner(currentFamilyId))
                return Forbid();

            var member = await _context.FamilyMembers.FirstOrDefaultAsync(
                m => m.Id == memberId && m.FamilyId == currentFamilyId);

            if (member == null) return NotFound();

            _context.FamilyMembers.Remove(member);

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                return BadRequest(
                    "Нельзя удалить участника, у которого есть связанные доходы или расходы.");
            }

            return NoContent();
        }
    }
}

public class FamilyMemberDto
{
    [StringLength(50)]
    public string? Name { get; set; }

    public string? RelationshipType { get; set; }

    public List<string>? IncomeTypes { get; set; }

    // UserId, FamilyId и Role принимаются только для совместимости DTO.
    // Контроллер не доверяет этим значениям при изменении участника.
    public string? UserId { get; set; }

    public string? FamilyId { get; set; }

    public string? Role { get; set; }
}
