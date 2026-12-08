
using BudgetApi.Models;
using BudgetApi.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace BudgetApi.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class ExpensesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ExpensesController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Expense>>> GetExpenses(
            [FromQuery] string? memberId = null,
            [FromQuery] DateTime? startDate = null,
            [FromQuery] DateTime? endDate = null,
            [FromQuery] bool? isPlanned = null)
        {
            IQueryable<Expense> query = _context.Expenses;

            if (!string.IsNullOrEmpty(memberId))
                query = query.Where(e => e.FamilyMemberId == memberId);

            if (startDate.HasValue)
                query = query.Where(e => e.Date >= startDate.Value);

            if (endDate.HasValue)
                query = query.Where(e => e.Date <= endDate.Value);

            if (isPlanned.HasValue)
                query = query.Where(e => e.IsPlanned == isPlanned.Value);

            return await query.ToListAsync();
        }

        [HttpPost]
        public async Task<ActionResult<Expense>> PostExpense(
            [FromBody] ExpenseDto expenseDto)
        {
            if (expenseDto.Amount <= 0)
                return BadRequest("Сумма расхода должна быть больше нуля.");

            var expense = new Expense
            {
                Id = Guid.NewGuid().ToString(),
                Amount = expenseDto.Amount,
                Category = expenseDto.Category,
                Date = expenseDto.Date,
                FamilyMemberId = expenseDto.FamilyMemberId,
                Description = expenseDto.Description ?? string.Empty,
                Account = expenseDto.AccountType,
                IsPlanned = expenseDto.IsPlanned
            };

            var account = await _context.Accounts
                .FirstOrDefaultAsync(a =>
                    a.AccountType == expenseDto.AccountType);

            if (account == null)
                return BadRequest("Счёт не найден.");

            if (!expenseDto.IsPlanned)
            {
                if (account.Balance < expenseDto.Amount)
                    return BadRequest("Недостаточно средств на счёте.");

                account.Balance -= expenseDto.Amount;
            }

            _context.Expenses.Add(expense);
            await _context.SaveChangesAsync();

            return Ok(expense);
        }

        [HttpPut("{id}")]
        public async Task<ActionResult<Expense>> UpdateExpense(
            string id,
            [FromBody] ExpenseDto expenseDto)
        {
            if (expenseDto.Amount <= 0)
                return BadRequest("Сумма расхода должна быть больше нуля.");

            var expense = await _context.Expenses.FindAsync(id);

            if (expense == null)
                return NotFound("Расход не найден.");

            var oldAccount = await _context.Accounts
                .FirstOrDefaultAsync(a => a.AccountType == expense.Account);

            var newAccount = await _context.Accounts
                .FirstOrDefaultAsync(a => a.AccountType == expenseDto.AccountType);

            if (newAccount == null)
                return BadRequest("Счёт не найден.");

            // Возвращаем прежнюю сумму на старый счёт,
            // если расход уже был выполнен.
            if (!expense.IsPlanned && oldAccount != null)
            {
                oldAccount.Balance += expense.Amount;
            }

            // Списываем новую сумму, если новый расход выполнен.
            if (!expenseDto.IsPlanned)
            {
                if (newAccount.Balance < expenseDto.Amount)
                {
                    // Если средств недостаточно, возвращаем старое списание.
                    if (!expense.IsPlanned && oldAccount != null)
                        oldAccount.Balance -= expense.Amount;

                    return BadRequest("Недостаточно средств на выбранном счёте.");
                }

                newAccount.Balance -= expenseDto.Amount;
            }

            expense.Amount = expenseDto.Amount;
            expense.Category = expenseDto.Category;
            expense.Date = expenseDto.Date;
            expense.FamilyMemberId = expenseDto.FamilyMemberId;
            expense.Description = expenseDto.Description ?? string.Empty;
            expense.Account = expenseDto.AccountType;
            expense.IsPlanned = expenseDto.IsPlanned;

            await _context.SaveChangesAsync();

            return Ok(expense);
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteExpense(string id)
        {
            var expense = await _context.Expenses.FindAsync(id);

            if (expense == null)
                return NotFound();

            // При удалении выполненного расхода возвращаем деньги.
            if (!expense.IsPlanned)
            {
                var account = await _context.Accounts
                    .FirstOrDefaultAsync(a => a.AccountType == expense.Account);

                if (account != null)
                    account.Balance += expense.Amount;
            }

            _context.Expenses.Remove(expense);
            await _context.SaveChangesAsync();

            return NoContent();
        }

        [HttpPatch("{id}/complete")]
        public async Task<IActionResult> CompletePlannedExpense(string id)
        {
            var expense = await _context.Expenses.FindAsync(id);

            if (expense == null)
                return NotFound();

            if (!expense.IsPlanned)
                return BadRequest("Этот расход уже выполнен.");

            var account = await _context.Accounts
                .FirstOrDefaultAsync(a => a.AccountType == expense.Account);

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
