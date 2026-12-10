
using BudgetApi.Models;
using BudgetApi.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace BudgetApi.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class IncomesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public IncomesController(AppDbContext context)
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

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Income>>> GetIncomes(
            [FromQuery] string? memberId = null,
            [FromQuery] DateTime? startDate = null,
            [FromQuery] DateTime? endDate = null)
        {
            var familyId = await GetCurrentFamilyId();
            if (familyId == null) return Forbid();

            var query = _context.Incomes
                .Include(i => i.FamilyMember)
                .Where(i => i.FamilyMember != null &&
                            i.FamilyMember.FamilyId == familyId);

            if (!string.IsNullOrEmpty(memberId))
                query = query.Where(i => i.FamilyMemberId == memberId);

            if (startDate.HasValue)
                query = query.Where(i => i.Date >= startDate.Value.ToUniversalTime());

            if (endDate.HasValue)
                query = query.Where(i => i.Date <= endDate.Value.ToUniversalTime());

            return Ok(await query.ToListAsync());
        }

        [HttpPost]
        public async Task<ActionResult<Income>> PostIncome(
            [FromBody] IncomeCreateDto dto)
        {
            if (dto.Amount <= 0)
                return BadRequest("Сумма дохода должна быть больше нуля.");

            var familyId = await GetCurrentFamilyId();
            if (familyId == null) return Forbid();

            var member = await _context.FamilyMembers.FirstOrDefaultAsync(
                m => m.Id == dto.FamilyMemberId && m.FamilyId == familyId);

            if (member == null)
                return BadRequest("Участник не принадлежит вашей семье.");

            var account = await _context.Accounts.FirstOrDefaultAsync(
                a => a.FamilyId == familyId && a.AccountType == 0);

            if (account == null)
                return NotFound("Основной счёт семьи не найден.");

            var income = new Income
            {
                Id = Guid.NewGuid().ToString(),
                Amount = dto.Amount,
                Type = dto.Type,
                FamilyMemberId = member.Id,
                Date = dto.Date
            };

            account.Balance += dto.Amount;
            _context.Incomes.Add(income);
            await _context.SaveChangesAsync();

            return Ok(income);
        }

        [HttpPut("{id}")]
        public async Task<ActionResult<Income>> UpdateIncome(
            string id,
            [FromBody] IncomeUpdateDto dto)
        {
            if (dto.Amount <= 0)
                return BadRequest("Сумма дохода должна быть больше нуля.");

            var familyId = await GetCurrentFamilyId();
            if (familyId == null) return Forbid();

            var income = await _context.Incomes
                .Include(i => i.FamilyMember)
                .FirstOrDefaultAsync(i =>
                    i.Id == id &&
                    i.FamilyMember != null &&
                    i.FamilyMember.FamilyId == familyId);

            if (income == null)
                return NotFound("Доход не найден.");

            var newMember = await _context.FamilyMembers.FirstOrDefaultAsync(
                m => m.Id == dto.FamilyMemberId && m.FamilyId == familyId);

            if (newMember == null)
                return BadRequest("Участник не принадлежит вашей семье.");

            var account = await _context.Accounts.FirstOrDefaultAsync(
                a => a.FamilyId == familyId && a.AccountType == 0);

            if (account == null)
                return NotFound("Основной счёт семьи не найден.");

            account.Balance += dto.Amount - income.Amount;

            income.Amount = dto.Amount;
            income.Type = dto.Type;
            income.Date = dto.Date;
            income.FamilyMemberId = newMember.Id;

            await _context.SaveChangesAsync();
            return Ok(income);
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteIncome(string id)
        {
            var familyId = await GetCurrentFamilyId();
            if (familyId == null) return Forbid();

            var income = await _context.Incomes
                .Include(i => i.FamilyMember)
                .FirstOrDefaultAsync(i =>
                    i.Id == id &&
                    i.FamilyMember != null &&
                    i.FamilyMember.FamilyId == familyId);

            if (income == null)
                return NotFound("Доход не найден.");

            var account = await _context.Accounts.FirstOrDefaultAsync(
                a => a.FamilyId == familyId && a.AccountType == 0);

            if (account == null)
                return NotFound("Основной счёт семьи не найден.");

            account.Balance -= income.Amount;
            _context.Incomes.Remove(income);

            await _context.SaveChangesAsync();
            return NoContent();
        }
    }

    public class IncomeCreateDto
    {
        public decimal Amount { get; set; }
        public required string Type { get; set; }
        public required string FamilyMemberId { get; set; }
        public DateTime Date { get; set; }
    }

    public class IncomeUpdateDto
    {
        public decimal Amount { get; set; }
        public required string Type { get; set; }
        public required string FamilyMemberId { get; set; }
        public DateTime Date { get; set; }
    }
}
