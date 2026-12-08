
import React, { useState, useEffect } from 'react';
import { IncomeType, FamilyMember, Income } from '../../types';
import { XIcon, Loader2Icon } from 'lucide-react';
import { formatDateToYYYYMMDD } from '../../utils/dateUtils';
import { familyApi, budgetApi } from '../../api';
import { useNavigate } from 'react-router-dom';

interface IncomeFormProps {
  onClose: () => void;
  onSaved?: () => void;
  income?: Income;
}

const IncomeForm: React.FC<IncomeFormProps> = ({
  onClose,
  onSaved,
  income
}) => {
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [currentMember, setCurrentMember] = useState<FamilyMember | null>(null);

  const [amount, setAmount] = useState<number>(income?.amount ?? 0);
  const [type, setType] = useState<IncomeType>(
    income?.type ?? IncomeType.SALARY
  );

  const [date, setDate] = useState<string>(
    income
      ? formatDateToYYYYMMDD(new Date(income.date))
      : formatDateToYYYYMMDD(new Date())
  );

  const [familyId, setFamilyId] = useState<string>('');
  const [familyMemberId, setFamilyMemberId] = useState<string>(
    income?.familyMemberId ?? ''
  );

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const navigate = useNavigate();
  const isEditing = Boolean(income);

  useEffect(() => {
    let isMounted = true;

    const checkFamily = async () => {
      try {
        const response = (await familyApi.getCurrentMember()).data;
        const membersResponse = await familyApi.getMembers(
          response.member.familyId
        );

        if (!isMounted) return;

        if (response.isMember) {
          setCurrentMember(response.member);
          setFamilyMembers(membersResponse);
          setFamilyId(response.member.familyId);

          setFamilyMemberId(
            income?.familyMemberId ?? response.member.id
          );
        } else {
          navigate('/families/create');
        }
      } catch (err) {
        if (isMounted) {
          console.error('Ошибка загрузки участников семьи:', err);
          setErrorMessage('Не удалось загрузить участников семьи.');
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    checkFamily();

    return () => {
      isMounted = false;
    };
  }, [navigate, income]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!familyMemberId && !currentMember?.id) {
      setErrorMessage('Выберите члена семьи.');
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setErrorMessage('Сумма дохода должна быть больше нуля.');
      return;
    }

    const incomeData = {
      amount,
      type,
      date: new Date(date).toISOString(),
      familyMemberId: familyMemberId || currentMember!.id
    };

    try {
      setIsSaving(true);

      if (income) {
        await budgetApi.incomes.update(income.id, incomeData);
      } else {
        await budgetApi.incomes.create(incomeData);
      }

      onSaved?.();
      onClose();
    } catch (error) {
      console.error('Failed to save income:', error);
      setErrorMessage(
        isEditing
          ? 'Не удалось сохранить изменения дохода.'
          : 'Не удалось добавить доход.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <Loader2Icon
          className="animate-spin text-blue-500"
          size={32}
        />
      </div>
    );
  }

  return (
    <div className="bg-white p-6 rounded-lg shadow-md mb-6">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-semibold text-gray-800">
          {isEditing ? 'Редактирование дохода' : 'Добавление дохода'}
        </h2>

        <button
          type="button"
          onClick={onClose}
          className="text-gray-500 hover:text-gray-700"
        >
          <XIcon size={20} />
        </button>
      </div>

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
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full p-2 border border-gray-300 rounded-md focus:ring-green-500 focus:border-green-500"
              required
            />
          </div>

          <div>
            <label
              htmlFor="type"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Тип дохода
            </label>

            <select
              id="type"
              value={type}
              onChange={(e) => setType(e.target.value as IncomeType)}
              className="w-full p-2 border border-gray-300 rounded-md focus:ring-green-500 focus:border-green-500"
            >
              {Object.values(IncomeType).map((incomeType) => (
                <option key={incomeType} value={incomeType}>
                  {incomeType.charAt(0).toUpperCase() + incomeType.slice(1)}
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
              onChange={(e) => setDate(e.target.value)}
              className="w-full p-2 border border-gray-300 rounded-md focus:ring-green-500 focus:border-green-500"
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
              onChange={(e) => setFamilyMemberId(e.target.value)}
              className="w-full p-2 border border-gray-300 rounded-md focus:ring-green-500 focus:border-green-500"
              required
            >
              <option value="">-- Выберите члена семьи --</option>

              {familyMembers.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name} ({member.relationshipType})
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMessage && (
          <p className="mb-4 text-sm text-red-600">
            {errorMessage}
          </p>
        )}

        <div className="flex justify-end space-x-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Отмена
          </button>

          <button
            type="submit"
            disabled={isSaving}
            className="flex items-center px-4 py-2 bg-green-500 text-white rounded-md hover:bg-green-600 disabled:opacity-50"
          >
            {isSaving && (
              <Loader2Icon size={16} className="animate-spin mr-2" />
            )}

            {isEditing ? 'Сохранить изменения' : 'Добавить доход'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default IncomeForm;
