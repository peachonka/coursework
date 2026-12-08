
import React, { useCallback, useEffect, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import { FamilyMember } from '../../types';
import { budgetApi, familyApi } from '../../api';
import { Menu, Loader2Icon } from 'lucide-react';

const AppLayout: React.FC = () => {
  const [familyId, setCurrentFamilyId] = useState<string>('');
  const [currentMember, setCurrentMember] = useState<FamilyMember | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [totalFamilyBalance, setTotalFamilyBalance] = useState<number>(0);
  const [incomingRequests, setIncomingRequests] = useState<any[]>([]);

  const navigate = useNavigate();

  // Получение актуального общего баланса семьи
  const fetchFamilyBalance = useCallback(async (fid: string) => {
    try {
      const accounts = await budgetApi.accounts.getFamilyAccounts(fid);
      const total = accounts.reduce(
        (sum, acc) => sum + Number(acc.balance || 0),
        0
      );
      setTotalFamilyBalance(total);
    } catch (error) {
      console.error('Ошибка при получении баланса:', error);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const checkFamily = async () => {
      try {
        const memberResponse = (await familyApi.getCurrentMember()).data;
        const familyResponse = (await familyApi.getCurrentFamily()).data;
        const incomingRes = await familyApi.getIncomingRequests();

        if (!isMounted) return;

        setIncomingRequests(incomingRes);

        if (!memberResponse.isMember || !familyResponse.hasFamily) {
          navigate('/families/create');
          return;
        }

        setCurrentMember(memberResponse.member);
        setCurrentFamilyId(familyResponse.family.id);
      } catch (err) {
        if (isMounted) {
          console.error('Ошибка при проверке семьи:', err);
          navigate('/families/create');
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
  }, [navigate]);

  // Загружаем баланс при установке или изменении familyId
  useEffect(() => {
    if (familyId) {
      fetchFamilyBalance(familyId);
    }
  }, [familyId, fetchFamilyBalance]);

  // Функция, которую страницы могут вызывать после изменения доходов/расходов
  const refreshFamilyBalance = useCallback(async () => {
    if (familyId) {
      await fetchFamilyBalance(familyId);
    }
  }, [familyId, fetchFamilyBalance]);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <Loader2Icon className="animate-spin text-blue-500" size={32} />
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <div className={`
        left-0 z-40 absolute
        ${isSidebarOpen ? 'flex' : 'hidden'}
        md:flex md:relative w-64 bg-white h-full
      `}>
        <Sidebar
          currentMember={currentMember}
          isLoading={isLoading}
          incomingCnt={incomingRequests.length}
          handleClose={() => setIsSidebarOpen(false)}
        />
      </div>

      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-30 md:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      <div className="flex flex-col flex-1 overflow-hidden">
        <header className="bg-white shadow-sm z-10 h-20">
          <div className="px-4 py-3 sm:px-6 flex items-center md:justify-end justify-between">
            <button
              className="md:hidden p-2 rounded-md bg-white"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            >
              <Menu size={24} />
            </button>

            <div className="flex items-center space-x-4">
              <div className="text-right">
                <div className="text-sm font-medium text-gray-600">
                  Общий баланс
                </div>
                <div className={`text-xl font-bold ${
                  totalFamilyBalance >= 0 ? 'text-green-600' : 'text-red-600'
                }`}>
                  {totalFamilyBalance.toLocaleString()} ₽
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet context={{ refreshFamilyBalance }} />
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
