
import React, { useState, useEffect } from 'react';
import {
  ExpenseCategory,
  FamilyMember,
  Expense
} from '../../types';
import {
  XIcon,
  AlertCircleIcon,
  Loader2Icon
} from 'lucide-react';
import { formatDateToYYYYMMDD } from '../../utils/dateUtils';
import { familyApi, budgetApi } from '../../api';
import { useNavigate } from 'react-router-dom';

type AccountTypeCode = 0 | 1 | 2;

const ACCOUNT_LABELS: Record<AccountTypeCode, string> = {
  0: 'Текущий капитал',
  1: 'Резервный капитал',
  2: 'Инвестиционный капитал'
};

interface ExpenseFormProps {
  onClose: () => void;
  isPlanned: boolean;
  onExpenseAdded?: (expense: Expense) => void;
  onExpenseSaved?: () => void | Promise<void>;
  expense?: Expense;
}

const getAccountCode = (value: number | undefined): AccountTypeCode => {
  if (value === 1) return 1;
  if (value === 2) return 2;
  return 0;
};

const ExpenseForm: React.FC<ExpenseFormProps> = ({
  onClose,
  isPlanned,
  onExpenseAdded,
  onExpenseSaved,
  expense
}) => {
  const [familyMemberId, setFamilyMemberId] = useState<string>(
    expense?.familyMemberId || ''
  );

  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [accountBalances, setAccountBalances] = useState<
    Record<AccountTypeCode, number>
  >({
    0: 0,
    1: 0,
    2: 0
  });

  const [selectedAccountType, setSelectedAccountType] =
    useState<AccountTypeCode>(getAccountCode(expense?.account));

  const [amount, setAmount] = useState<number>(expense?.amount ?? 0);

  const [category, setCategory] = useState<ExpenseCategory>(
    expense?.category ?? ExpenseCategory.FOOD
  );

  const [date, setDate] = useState<string>(
    expense?.date
      ? formatDateToYYYYMMDD(new Date(expense.date))
      : formatDateToYYYYMMDD(new Date())
  );

  const [description, setDescription] = useState<string>(
    expense?.description ?? ''
  );

  const [error, setError] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;

    const loadData = async () => {
      try {
        const currentMember = await familyApi.getCurrentMember();

        if (!currentMember.data.isMember) {
          navigate('/families/create');
          return;
        }

        const familyId = currentMember.data.member.familyId;

        const [members, accounts] = await Promise.all([
          familyApi.getMembers(familyId),
          budgetApi.accounts.getFamilyAccounts(familyId)
        ]);

        if (!isMounted) return;

        setFamilyMembers(members);

        if (!expense) {
          setFamilyMemberId(currentMember.data.member.id);
        }

        const balances: Record<AccountTypeCode, number> = {
          0: 0,
          1: 0,
          2: 0
        };

        accounts.forEach((account: { accountType: number; balance: number }) => {
          const code = getAccountCode(account.accountType);
          balances[code] = account.balance;
        });

        setAccountBalances(balances);
      } catch (err) {
        console.error('Ошибка загрузки данных:', err);
        setError('Не удалось загрузить данные семьи.');
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    loadData();

    return () => {
      isMounted = false;
    };
  }, [navigate, expense]);

  const totalBalance =
    accountBalances[0] +
    accountBalances[1] +
    accountBalances[2];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!familyMemberId) {
      setError('Выберите члена семьи.');
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Сумма расхода должна быть больше нуля.');
      return;
    }

    // При редактировании возвращаем прежнюю сумму
    // в расчёте доступного остатка того же счёта.
    const oldAmountOnSameAccount =
      expense &&
      !expense.isPlanned &&
      getAccountCode(expense.account) === selectedAccountType
        ? expense.amount
        : 0;

    if (!isPlanned) {
      const availableBalance =
        accountBalances[selectedAccountType] + oldAmountOnSameAccount;

      if (availableBalance < amount) {
        setError(
          `Недостаточно средств на выбранном счёте. Доступно: ${availableBalance.toLocaleString()} ₽.`
        );
        return;
      }
    }

    setIsSaving(true);

    try {
      const expenseData = {
        amount,
        category,
        date: new Date(date).toISOString(),
        familyMemberId,
        description,
        isPlanned,
        // Backend AccountType — числовой enum: 0, 1 или 2.
        accountType: selectedAccountType
      };

      if (expense) {
        await budgetApi.expenses.update(expense.id, expenseData);
      } else {
        const newExpense = await budgetApi.expenses.create(expenseData);
        onExpenseAdded?.(newExpense);
      }

      await onExpenseSaved?.();
      onClose();
    } catch (err: any) {
      console.error(
        'Failed to save expense:',
        err,
        err?.response?.data
      );

      const serverMessage = err?.response?.data;

      setError(
        typeof serverMessage === 'string'
          ? serverMessage
          : expense
            ? 'Не удалось изменить расход. Проверьте введённые данные.'
            : 'Не удалось добавить расход. Проверьте введённые данные.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <Loader2Icon className="animate-spin text-blue-500" size={32} />
      </div>
    );
  }

  return (
    <div className="bg-white p-6 rounded-lg shadow-md mb-6">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-semibold text-gray-800">
          {expense
            ? 'Редактирование расхода'
            : isPlanned
              ? 'Планирование будущего расхода'
              : 'Добавление расхода'}
        </h2>

        <button
          onClick={onClose}
          className="text-gray-500 hover:text-gray-700"
          type="button"
        >
          <XIcon size={20} />
        </button>
      </div>

      {!isPlanned && (
        <div className="mb-4 space-y-2">
          {(Object.entries(ACCOUNT_LABELS) as [string, string][]).map(
            ([code, label]) => (
              <div
                key={code}
                className="flex justify-between items-center"
              >
                <span>{label}:</span>
                <span className="font-medium">
                  {accountBalances[Number(code) as AccountTypeCode].toLocaleString()} ₽
                </span>
              </div>
            )
          )}

          {totalBalance <= 0 && !expense && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-red-600 flex items-start">
              <AlertCircleIcon size={20} className="mr-2 flex-shrink-0" />
              <p className="text-sm">
                Внимание: общий баланс составляет{' '}
                {totalBalance.toLocaleString()} ₽.
              </p>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md text-red-600">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <label
              htmlFor="amount"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Сумма (₽)
            </label>
            <input
              type="number"
              id="amount"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={e => setAmount(Number(e.target.value))}
              className="w-full p-2 border border-gray-300 rounded-md focus:ring-red-500 focus:border-red-500"
              required
            />
          </div>

          <div>
            <label
              htmlFor="category"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Категория
            </label>
            <select
              id="category"
              value={category}
              onChange={e =>
                setCategory(e.target.value as ExpenseCategory)
              }
              className="w-full p-2 border border-gray-300 rounded-md focus:ring-red-500 focus:border-red-500"
            >
              {Object.values(ExpenseCategory).map(cat => (
                <option key={cat} value={cat}>
                  {cat.charAt(0).toUpperCase() + cat.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="date"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Дата
            </label>
            <input
              type="date"
              id="date"
              value={date}
              onChange={e => setDate(e.target.value)}
              className="w-full p-2 border border-gray-300 rounded-md focus:ring-red-500 focus:border-red-500"
              required
            />
          </div>

          <div>
            <label
              htmlFor="familyMember"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Член семьи
            </label>
            <select
              id="familyMember"
              value={familyMemberId}
              onChange={e => setFamilyMemberId(e.target.value)}
              className="w-full p-2 border border-gray-300 rounded-md focus:ring-red-500 focus:border-red-500"
              required
            >
              <option value="">-- Выберите члена семьи --</option>
              {familyMembers.map(member => (
                <option key={member.id} value={member.id}>
                  {member.name} ({member.relationshipType})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="description"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Описание
            </label>
            <input
              type="text"
              id="description"
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="w-full p-2 border border-gray-300 rounded-md focus:ring-red-500 focus:border-red-500"
              placeholder="Введите краткое описание"
            />
          </div>

          <div>
            <label
              htmlFor="accountType"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Счёт списания
            </label>
            <select
              id="accountType"
              value={selectedAccountType}
              onChange={e =>
                setSelectedAccountType(
                  Number(e.target.value) as AccountTypeCode
                )
              }
              className="w-full p-2 border border-gray-300 rounded-md focus:ring-red-500 focus:border-red-500"
              disabled={isPlanned}
            >
              <option value={0}>
                Основной ({accountBalances[0].toLocaleString()} ₽)
              </option>
              <option value={1}>
                Резервный ({accountBalances[1].toLocaleString()} ₽)
              </option>
              <option value={2}>
                Инвестиционный ({accountBalances[2].toLocaleString()} ₽)
              </option>
            </select>
          </div>
        </div>

        <div className="flex justify-end space-x-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
          >
            Отмена
          </button>

          <button
            type="submit"
            disabled={isSaving}
            className={`px-4 py-2 ${
              isPlanned
                ? 'bg-amber-500 hover:bg-amber-600'
                : 'bg-red-500 hover:bg-red-600'
            } text-white rounded-md disabled:opacity-50`}
          >
            {isSaving ? (
              <Loader2Icon className="animate-spin" size={18} />
            ) : expense ? (
              'Сохранить изменения'
            ) : isPlanned ? (
              'Запланировать расход'
            ) : (
              'Добавить расход'
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default ExpenseForm;
