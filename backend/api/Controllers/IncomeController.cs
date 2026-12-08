
using BudgetApi.Models;
using BudgetApi.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BudgetApi.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class IncomesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public IncomesController(AppDbContext context)
        {
            _context = context;
        }

        // GET: api/incomes
        [HttpGet]
        public async Task<ActionResult<IEnumerable<Income>>> GetIncomes(
            [FromQuery] string? memberId = null,
            [FromQuery] DateTime? startDate = null,
            [FromQuery] DateTime? endDate = null)
        {
            try
            {
                IQueryable<Income> query = _context.Incomes
                    .Include(i => i.FamilyMember);

                if (!string.IsNullOrEmpty(memberId))
                    query = query.Where(i => i.FamilyMemberId == memberId);

                if (startDate.HasValue)
                    query = query.Where(i => i.Date >= startDate.Value.ToUniversalTime());

                if (endDate.HasValue)
                    query = query.Where(i => i.Date <= endDate.Value.ToUniversalTime());

                return Ok(await query.ToListAsync());
            }
            catch (Exception ex)
            {
                return StatusCode(500, $"Internal server error: {ex.Message}");
            }
        }

        // POST: api/incomes
        [HttpPost]
        public async Task<ActionResult<Income>> PostIncome(
            [FromBody] IncomeCreateDto incomeDto)
        {
            if (incomeDto.Amount <= 0)
                return BadRequest("Сумма дохода должна быть больше нуля.");

            var member = await _context.FamilyMembers
                .FirstOrDefaultAsync(m => m.Id == incomeDto.FamilyMemberId);

            if (member == null)
                return NotFound("Участник семьи не найден.");

            var account = await _context.Accounts
                .FirstOrDefaultAsync(a =>
                    a.FamilyId == member.FamilyId &&
                    a.AccountType == 0);

            if (account == null)
                return NotFound("Основной счёт семьи не найден.");

            var income = new Income
            {
                Id = Guid.NewGuid().ToString(),
                Amount = incomeDto.Amount,
                Type = incomeDto.Type,
                FamilyMemberId = incomeDto.FamilyMemberId,
                Date = incomeDto.Date
            };

            account.Balance += incomeDto.Amount;

            _context.Incomes.Add(income);

            await _context.SaveChangesAsync();

            return Ok(income);
        }

        // PUT: api/incomes/{id}
        [HttpPut("{id}")]
        public async Task<ActionResult<Income>> UpdateIncome(
            string id,
            [FromBody] IncomeUpdateDto incomeDto)
        {
            if (incomeDto.Amount <= 0)
                return BadRequest("Сумма дохода должна быть больше нуля.");

            var income = await _context.Incomes
                .Include(i => i.FamilyMember)
                .FirstOrDefaultAsync(i => i.Id == id);

            if (income == null)
                return NotFound("Доход не найден.");

            var newMember = await _context.FamilyMembers
                .FirstOrDefaultAsync(m => m.Id == incomeDto.FamilyMemberId);

            if (newMember == null)
                return NotFound("Участник семьи не найден.");

            if (income.FamilyMember == null ||
                income.FamilyMember.FamilyId != newMember.FamilyId)
            {
                return BadRequest(
                    "Нельзя перенести доход в другую семью.");
            }

            var account = await _context.Accounts
                .FirstOrDefaultAsync(a =>
                    a.FamilyId == newMember.FamilyId &&
                    a.AccountType == 0);

            if (account == null)
                return NotFound("Основной счёт семьи не найден.");

            // Корректируем баланс на разницу между старой и новой суммой.
            account.Balance += incomeDto.Amount - income.Amount;

            income.Amount = incomeDto.Amount;
            income.Type = incomeDto.Type;
            income.Date = incomeDto.Date;
            income.FamilyMemberId = incomeDto.FamilyMemberId;

            await _context.SaveChangesAsync();

            return Ok(income);
        }

        // DELETE: api/incomes/{id}
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteIncome(string id)
        {
            var income = await _context.Incomes
                .Include(i => i.FamilyMember)
                .FirstOrDefaultAsync(i => i.Id == id);

            if (income == null)
                return NotFound("Доход не найден.");

            if (income.FamilyMember == null)
                return BadRequest("Не найден участник семьи для этого дохода.");

            var account = await _context.Accounts
                .FirstOrDefaultAsync(a =>
                    a.FamilyId == income.FamilyMember.FamilyId &&
                    a.AccountType == 0);

            if (account == null)
                return NotFound("Основной счёт семьи не найден.");

            // При удалении дохода отменяем его влияние на баланс.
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
