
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
    public class ExpensesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ExpensesController(AppDbContext context)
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
        public async Task<ActionResult<IEnumerable<Expense>>> GetExpenses(
            [FromQuery] string? memberId = null,
            [FromQuery] DateTime? startDate = null,
            [FromQuery] DateTime? endDate = null,
            [FromQuery] bool? isPlanned = null)
        {
            var familyId = await GetCurrentFamilyId();
            if (familyId == null) return Forbid();

            var query = _context.Expenses
                .Include(e => e.FamilyMember)
                .Where(e => e.FamilyMember != null &&
                            e.FamilyMember.FamilyId == familyId);

            if (!string.IsNullOrEmpty(memberId))
                query = query.Where(e => e.FamilyMemberId == memberId);

            if (startDate.HasValue)
                query = query.Where(e => e.Date >= startDate.Value);

            if (endDate.HasValue)
                query = query.Where(e => e.Date <= endDate.Value);

            if (isPlanned.HasValue)
                query = query.Where(e => e.IsPlanned == isPlanned.Value);

            return Ok(await query.ToListAsync());
        }

        [HttpPost]
        public async Task<ActionResult<Expense>> PostExpense(
            [FromBody] ExpenseDto dto)
        {
            if (dto.Amount <= 0)
                return BadRequest("Сумма расхода должна быть больше нуля.");

            var familyId = await GetCurrentFamilyId();
            if (familyId == null) return Forbid();

            var member = await _context.FamilyMembers.FirstOrDefaultAsync(
                m => m.Id == dto.FamilyMemberId && m.FamilyId == familyId);

            if (member == null)
                return BadRequest("Участник не принадлежит вашей семье.");

            var account = await _context.Accounts.FirstOrDefaultAsync(
                a => a.FamilyId == familyId &&
                     a.AccountType == dto.AccountType);

            if (account == null)
                return BadRequest("Счёт вашей семьи не найден.");

            if (!dto.IsPlanned)
            {
                if (account.Balance < dto.Amount)
                    return BadRequest("Недостаточно средств на счёте.");

                account.Balance -= dto.Amount;
            }

            var expense = new Expense
            {
                Id = Guid.NewGuid().ToString(),
                Amount = dto.Amount,
                Category = dto.Category,
                Date = dto.Date,
                FamilyMemberId = member.Id,
                Description = dto.Description ?? string.Empty,
                Account = dto.AccountType,
                IsPlanned = dto.IsPlanned
            };

            _context.Expenses.Add(expense);
            await _context.SaveChangesAsync();

            return Ok(expense);
        }

        [HttpPut("{id}")]
        public async Task<ActionResult<Expense>> UpdateExpense(
            string id,
            [FromBody] ExpenseDto dto)
        {
            if (dto.Amount <= 0)
                return BadRequest("Сумма расхода должна быть больше нуля.");

            var familyId = await GetCurrentFamilyId();
            if (familyId == null) return Forbid();

            var expense = await _context.Expenses
                .Include(e => e.FamilyMember)
                .FirstOrDefaultAsync(e =>
                    e.Id == id &&
                    e.FamilyMember != null &&
                    e.FamilyMember.FamilyId == familyId);

            if (expense == null)
                return NotFound("Расход не найден.");

            var newMember = await _context.FamilyMembers.FirstOrDefaultAsync(
                m => m.Id == dto.FamilyMemberId && m.FamilyId == familyId);

            if (newMember == null)
                return BadRequest("Участник не принадлежит вашей семье.");

            var oldAccount = await _context.Accounts.FirstOrDefaultAsync(
                a => a.FamilyId == familyId &&
                     a.AccountType == expense.Account);

            var newAccount = await _context.Accounts.FirstOrDefaultAsync(
                a => a.FamilyId == familyId &&
                     a.AccountType == dto.AccountType);

            if (newAccount == null)
                return BadRequest("Счёт вашей семьи не найден.");

            // Возвращаем старое списание, если расход был выполнен.
            if (!expense.IsPlanned)
            {
                if (oldAccount == null)
                    return BadRequest("Старый счёт не найден.");

                oldAccount.Balance += expense.Amount;
            }

            // Списываем новую сумму, если новый расход выполнен.
            if (!dto.IsPlanned)
            {
                if (newAccount.Balance < dto.Amount)
                {
                    // Восстанавливаем старый баланс при ошибке.
                    if (!expense.IsPlanned && oldAccount != null)
                        oldAccount.Balance -= expense.Amount;

                    return BadRequest("Недостаточно средств на выбранном счёте.");
                }

                newAccount.Balance -= dto.Amount;
            }

            expense.Amount = dto.Amount;
            expense.Category = dto.Category;
            expense.Date = dto.Date;
            expense.FamilyMemberId = newMember.Id;
            expense.Description = dto.Description ?? string.Empty;
            expense.Account = dto.AccountType;
            expense.IsPlanned = dto.IsPlanned;

            await _context.SaveChangesAsync();
            return Ok(expense);
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteExpense(string id)
        {
            var familyId = await GetCurrentFamilyId();
            if (familyId == null) return Forbid();

            var expense = await _context.Expenses
                .Include(e => e.FamilyMember)
                .FirstOrDefaultAsync(e =>
                    e.Id == id &&
                    e.FamilyMember != null &&
                    e.FamilyMember.FamilyId == familyId);

            if (expense == null)
                return NotFound();

            if (!expense.IsPlanned)
            {
                var account = await _context.Accounts.FirstOrDefaultAsync(
                    a => a.FamilyId == familyId &&
                         a.AccountType == expense.Account);

                if (account == null)
                    return NotFound("Счёт не найден.");

                account.Balance += expense.Amount;
            }

            _context.Expenses.Remove(expense);
            await _context.SaveChangesAsync();

            return NoContent();
        }

        [HttpPatch("{id}/complete")]
        public async Task<IActionResult> CompletePlannedExpense(string id)
        {
            var familyId = await GetCurrentFamilyId();
            if (familyId == null) return Forbid();

            var expense = await _context.Expenses
                .Include(e => e.FamilyMember)
                .FirstOrDefaultAsync(e =>
                    e.Id == id &&
                    e.FamilyMember != null &&
                    e.FamilyMember.FamilyId == familyId);

            if (expense == null)
                return NotFound();

            if (!expense.IsPlanned)
                return BadRequest("Этот расход уже выполнен.");

            var account = await _context.Accounts.FirstOrDefaultAsync(
                a => a.FamilyId == familyId &&
                     a.AccountType == expense.Account);

            if (account == null)
                return BadRequest("Счёт не найден.");

            if (account.Balance < expense.Amount)
                return BadRequest("Недостаточно средств на счёте.");

            account.Balance -= expense.Amount;
            expense.IsPlanned = false;
            expense.Date = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            return Ok();
        }
    }
}

public class ExpenseDto
{
    public required decimal Amount { get; set; }
    public required string Category { get; set; }
    public required DateTime Date { get; set; }
    public required string FamilyMemberId { get; set; }
    public string? Description { get; set; }
    public required AccountType AccountType { get; set; }
    public required bool IsPlanned { get; set; }
}
