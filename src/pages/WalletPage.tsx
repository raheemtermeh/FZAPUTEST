import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../state/apiStore'
import { useLanguage } from '../contexts/LanguageContext'
import { formatCurrency, formatDate, formatNumberWithCommas, parseFormattedNumber, toPersianNumbers, sanitizeFormattedNumericInput } from '../utils/persianNumbers'
import { getErrorMessage } from '../utils/errorTranslator'
import { apiClient } from '../services/apiClient'
import { openPaymentGateway, getPaymentRequestMetadata } from '../utils/payment'
import BackButton from '../components/BackButton'
import Icon from '../components/Icon'

interface Transaction {
  id: string
  customer_id: string
  type: 'deposit' | 'withdraw' | 'booking_payment' | 'refund'
  amount: number
  status: 'pending' | 'completed' | 'failed'
  description?: string
  created_at: string
  updated_at: string
}

function getTransactionDescription(
  transaction: Transaction,
  t: (key: string) => string,
  language: string
): string {
  const typeLabels: Record<Transaction['type'], string> = {
    deposit: t('wallet.depositToWallet'),
    withdraw: t('wallet.withdrawFromWallet'),
    booking_payment: t('wallet.bookingPayment'),
    refund: t('wallet.refund'),
  }

  let desc = transaction.description?.trim() || typeLabels[transaction.type] || transaction.type

  if (transaction.type === 'refund') {
    desc = desc.replace(/\s*\(رزرو\s+[^)]+\)/g, '').trim()
    desc = desc.replace(/\s*\(Reservation\s+[^)]+\)/g, '').trim()
  }

  const normalizedDesc = desc.toLowerCase()
  if (normalizedDesc.includes('deposit') || desc.includes('واریز')) {
    desc = typeLabels.deposit
  } else if (normalizedDesc.includes('withdraw') || desc.includes('برداشت')) {
    desc = typeLabels.withdraw
  } else if (normalizedDesc.includes('refund') || desc.includes('بازپرداخت') || desc.includes('استرداد')) {
    desc = typeLabels.refund
  } else if (normalizedDesc.includes('booking') || normalizedDesc.includes('payment') || desc.includes('رزرو') || desc.includes('پرداخت')) {
    desc = typeLabels.booking_payment
  }

  return language === 'fa' ? toPersianNumbers(desc) : desc
}

export default function WalletPage() {
  const { state, dispatch } = useStore()
  const { t, isRTL, language } = useLanguage()
  const navigate = useNavigate()
  const [showDepositForm, setShowDepositForm] = useState(false)
  const [showWithdrawForm, setShowWithdrawForm] = useState(false)
  const [depositAmount, setDepositAmount] = useState('')
  const [withdrawAmount, setWithdrawAmount] = useState('')
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingTransactions, setIsLoadingTransactions] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [balance, setBalance] = useState(0)

  // Fetch transactions and balance on component mount
  useEffect(() => {
    fetchTransactions()
    fetchBalance()
  }, [])

  const fetchTransactions = async () => {
    try {
      setIsLoadingTransactions(true)
      setError(null)
      const response = await apiClient.get<{ transactions: Transaction[]; balance: number }>(
        '/customers/wallet/transactions/',
        undefined,
        { enabled: false }
      )
      if (response.transactions) {
        setTransactions(response.transactions)
      }
      if (response.balance !== undefined) {
        setBalance(response.balance)
      }
    } catch (err: any) {
      console.error('Error fetching transactions:', err)
      setError(getErrorMessage(err, language))
    } finally {
      setIsLoadingTransactions(false)
    }
  }

  const fetchBalance = async () => {
    try {
      const response = await apiClient.get<{ balance: number }>(
        '/customers/wallet/balance/',
        undefined,
        { enabled: false }
      )
      if (response.balance !== undefined) {
        setBalance(response.balance)
        // Update user balance in store if user exists
        if (state.auth.user) {
          dispatch({
            type: 'login',
            customer: { ...state.auth.user, balance: response.balance }
          })
        }
      }
    } catch (err: any) {
      console.error('Error fetching balance:', err)
    }
  }

  const handleDeposit = async () => {
    const amount = parseFormattedNumber(depositAmount)
    
    if (!depositAmount || amount <= 0) {
      setError(t('wallet.pleaseEnterValidAmount'))
      return
    }

    if (amount < 10000) {
      setError(t('wallet.minimumDepositAmount'))
      return
    }

    try {
      setIsLoading(true)
      setError(null)
      setSuccessMessage(null)
      
      const response = await apiClient.post<{ 
        success: boolean
        payment_id: string
        payment_url: string
        authority: string
        message: string
      }>('/customers/wallet/deposit/', {
        amount: amount,
        description: t('wallet.depositToWallet'),
        ...getPaymentRequestMetadata(),
      })
      
      if (response.success && response.payment_url) {
        sessionStorage.setItem('walletDeposit', 'true')
        await openPaymentGateway(response.payment_url)
      } else {
        setError(getErrorMessage(response.message || t('wallet.errorDepositing'), language))
        setIsLoading(false)
      }
    } catch (err: any) {
      console.error('Error depositing:', err)
      setError(getErrorMessage(err, language))
    } finally {
      setIsLoading(false)
    }
  }

  const handleWithdraw = async () => {
    const amount = parseFormattedNumber(withdrawAmount)
    
    if (!withdrawAmount || amount <= 0) {
      setError(t('wallet.pleaseEnterValidAmount'))
      return
    }

    if (amount < 50000) {
      setError(t('wallet.minimumWithdrawAmount'))
      return
    }

    if (amount > balance) {
      setError(t('wallet.insufficientBalance'))
      return
    }

    try {
      setIsLoading(true)
      setError(null)
      setSuccessMessage(null)
      
      const response = await apiClient.post<{ transaction: Transaction; new_balance: number; message: string }>('/customers/wallet/withdraw/', {
        amount: amount,
        description: t('wallet.withdrawFromWallet')
      })
      
      if (response.transaction && response.new_balance !== undefined) {
        setBalance(response.new_balance)
        // Update user balance in store
        if (state.auth.user) {
          dispatch({
            type: 'login',
            customer: { ...state.auth.user, balance: response.new_balance }
          })
        }
        
        // Add new transaction to list
        setTransactions(prev => [response.transaction, ...prev])
        
        setSuccessMessage(response.message || t('wallet.withdrawSuccess'))
        setWithdrawAmount('')
        setShowWithdrawForm(false)
        
        // Refresh transactions to get latest
        setTimeout(() => {
          fetchTransactions()
        }, 500)
      }
    } catch (err: any) {
      console.error('Error withdrawing:', err)
      setError(getErrorMessage(err, language))
    } finally {
      setIsLoading(false)
    }
  }

  // Clear messages after 5 seconds
  useEffect(() => {
    if (error || successMessage) {
      const timer = setTimeout(() => {
        setError(null)
        setSuccessMessage(null)
      }, 5000)
      return () => clearTimeout(timer)
    }
  }, [error, successMessage])

  return (
    <div className={`space-y-6 md:space-y-8 ${isRTL ? 'rtl' : 'ltr'}`}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BackButton fallbackPath="/" />
          <h1 className="text-responsive-xl font-bold">{t('wallet.wallet')}</h1>
        </div>
      </div>

      {/* Error/Success Messages */}
      {error && (
        <div className="glass-card p-4 bg-red-500/20 border border-red-500/50 rounded-lg">
          <div className="text-red-300 text-responsive-sm">{error}</div>
        </div>
      )}
      
      {successMessage && (
        <div className="glass-card p-4 bg-green-500/20 border border-green-500/50 rounded-lg">
          <div className="text-green-300 text-responsive-sm">{successMessage}</div>
        </div>
      )}

      {/* Balance Card */}
      <div className="glass-card p-4 sm:p-6 text-center space-y-4">
        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-r from-green-500 to-emerald-500 mx-auto grid place-items-center text-2xl sm:text-3xl font-bold shadow-glow">
          💰
        </div>
        <div>
          <div className="text-responsive-xl font-bold text-gradient">
            {formatCurrency(balance, language, t('common.currency') || 'تومان', 0)}
          </div>
          <div className="text-slate-400 text-responsive-sm">{t('wallet.balance')}</div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 gap-4">
        <button 
          onClick={() => {
            setShowDepositForm(true)
            setError(null)
            setSuccessMessage(null)
          }}
          className="glass-card p-4 text-center space-y-2 hover:shadow-2xl transition-all duration-300 hover:scale-[1.02]"
        >
          <div className="w-12 h-12 rounded-lg bg-gradient-to-r from-green-500 to-green-600 mx-auto grid place-items-center text-white text-xl">
            ➕
          </div>
          <div className="font-semibold text-responsive-sm">{t('wallet.deposit')}</div>
        </button>
        
        <button 
          onClick={() => {
            setShowWithdrawForm(true)
            setError(null)
            setSuccessMessage(null)
          }}
          className="glass-card p-4 text-center space-y-2 hover:shadow-2xl transition-all duration-300 hover:scale-[1.02]"
        >
          <div className="w-12 h-12 rounded-lg bg-gradient-to-r from-red-500 to-red-600 mx-auto grid place-items-center text-white text-xl">
            ➖
          </div>
          <div className="font-semibold text-responsive-sm">{t('wallet.withdraw')}</div>
        </button>
      </div>

      {/* Transaction History */}
      <div className="space-y-4">
        <h2 className="text-responsive-lg font-semibold">{t('wallet.transactionHistory')}</h2>
        {isLoadingTransactions ? (
          <div className="glass-card p-8 text-center">
            <div className="text-slate-400">{t('common.loading') || 'در حال بارگذاری...'}</div>
          </div>
        ) : transactions.length === 0 ? (
          <div className="glass-card p-8 text-center">
            <div className="text-slate-400">{t('wallet.noTransactions')}</div>
          </div>
        ) : (
          <div className="space-y-3">
            {transactions.map((transaction) => (
              <div key={transaction.id} className="glass-card p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-lg grid place-items-center text-white ${
                    transaction.type === 'deposit' ? 'bg-green-500' :
                    transaction.type === 'withdraw' || transaction.type === 'booking_payment' ? 'bg-red-500' :
                    'bg-blue-500'
                  }`}>
                    {transaction.type === 'deposit' ? '➕' : 
                     transaction.type === 'withdraw' || transaction.type === 'booking_payment' ? '➖' : '💰'}
                  </div>
                  <div className="flex-1">
                    <div className="font-semibold text-responsive-sm">
                      {getTransactionDescription(transaction, t, language)}
                    </div>
                    <div className="text-responsive-xs text-slate-400 mt-1">
                      {formatDate(transaction.created_at, language, {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </div>
                    {transaction.status === 'pending' && (
                      <div className="text-responsive-xs text-yellow-400/80 mt-1">
                        {t('wallet.pendingTransactionDesc')}
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <div className={`font-bold text-responsive-sm ${
                    transaction.type === 'deposit' ? 'text-green-400' :
                    transaction.type === 'withdraw' || transaction.type === 'booking_payment' ? 'text-red-400' :
                    'text-blue-400'
                  }`}>
                    {transaction.type === 'deposit' ? '+' : 
                     transaction.type === 'withdraw' || transaction.type === 'booking_payment' ? '-' : '+'}
                    {formatCurrency(transaction.amount, language, t('common.currency') || 'تومان', 0)}
                  </div>
                  <div className={`text-responsive-xs ${
                    transaction.status === 'completed' ? 'text-green-400' :
                    transaction.status === 'pending' ? 'text-yellow-400' :
                    'text-red-400'
                  }`}>
                    {transaction.status === 'completed' ? t('common.completed') :
                     transaction.status === 'pending' ? t('common.pending') :
                     t('wallet.failed')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Deposit Form Modal */}
      {showDepositForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 sm:p-6 z-50">
          <div className="glass-card p-4 sm:p-6 max-w-sm w-full space-y-4 animate-scale-in">
            <div className="flex items-center justify-between">
              <h2 className="text-responsive-lg font-bold">{t('wallet.deposit')}</h2>
              <button 
                onClick={() => {
                  setShowDepositForm(false)
                  setDepositAmount('')
                  setError(null)
                }}
                className="text-slate-400 hover:text-slate-200"
                disabled={isLoading}
              >
                <Icon name="close" className="w-5 h-5" />
              </button>
            </div>
            
            {error && (
              <div className="p-3 bg-red-500/20 border border-red-500/50 rounded-lg">
                <div className="text-red-300 text-responsive-xs">{error}</div>
              </div>
            )}
            
            <div>
              <label className="text-responsive-sm font-medium text-slate-300">{t('wallet.amount')}</label>
              <input 
                type="text" 
                inputMode="numeric"
                className="input w-full mt-1 text-slate-100 placeholder-slate-400"
                placeholder={t('wallet.enterAmount')}
                value={depositAmount ? (language === 'fa' 
                  ? toPersianNumbers(formatNumberWithCommas(depositAmount))
                  : formatNumberWithCommas(depositAmount)) : ''}
                onChange={(e) => {
                  setDepositAmount(sanitizeFormattedNumericInput(e.target.value))
                }}
                disabled={isLoading}
              />
              <div className="text-responsive-xs text-slate-400 mt-1">
                {t('wallet.minimumDeposit')}
              </div>
            </div>
            
            <div className="flex gap-3">
              <button 
                onClick={() => {
                  setShowDepositForm(false)
                  setDepositAmount('')
                  setError(null)
                }}
                className="btn-ghost flex-1"
                disabled={isLoading}
              >
                {t('common.cancel') || 'لغو'}
              </button>
              <button 
                onClick={handleDeposit}
                className="btn-primary flex-1"
                disabled={isLoading || !depositAmount || parseFormattedNumber(depositAmount) < 10000}
              >
                {isLoading ? t('wallet.processing') : t('wallet.deposit')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Withdraw Form Modal */}
      {showWithdrawForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 sm:p-6 z-50">
          <div className="glass-card p-4 sm:p-6 max-w-sm w-full space-y-4 animate-scale-in">
            <div className="flex items-center justify-between">
              <h2 className="text-responsive-lg font-bold">{t('wallet.withdraw')}</h2>
              <button 
                onClick={() => {
                  setShowWithdrawForm(false)
                  setWithdrawAmount('')
                  setError(null)
                }}
                className="text-slate-400 hover:text-slate-200"
                disabled={isLoading}
              >
                <Icon name="close" className="w-5 h-5" />
              </button>
            </div>
            
            {error && (
              <div className="p-3 bg-red-500/20 border border-red-500/50 rounded-lg">
                <div className="text-red-300 text-responsive-xs">{error}</div>
              </div>
            )}
            
            {!state.auth.user?.iban ? (
              <div className="p-4 bg-yellow-500/20 border-2 border-yellow-500/50 rounded-lg">
                <div className="flex items-start gap-2">
                  <Icon name="warning" className="w-5 h-5 text-yellow-400 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <div className="text-yellow-300 text-responsive-sm font-medium mb-2">
                      {t('wallet.ibanRequired') || 'IBAN Required'}
                    </div>
                    <div className="text-yellow-200/80 text-responsive-xs mb-3">
                      {t('wallet.ibanRequiredDesc') || 'You need to add your IBAN in profile settings before you can withdraw money.'}
                    </div>
                    <button
                      onClick={() => {
                        setShowWithdrawForm(false)
                        navigate('/profile')
                      }}
                      className="text-yellow-300 text-responsive-xs underline hover:text-yellow-200 font-medium"
                    >
                      {t('wallet.addIbanInProfile') || 'Go to Profile Settings →'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <label className="text-responsive-sm font-medium text-slate-300">{t('wallet.iban')}</label>
                <div className="flex items-stretch mt-1" dir="ltr">
                  <div className="bg-slate-700/50 border border-slate-600 border-r-0 rounded-l-lg px-3 py-2 text-slate-300 font-medium text-sm flex items-center justify-center min-w-[3rem] flex-shrink-0">
                    IR
                  </div>
                  <div className="bg-slate-800/50 border border-slate-600 rounded-r-lg px-3 py-2 text-slate-100 flex-1 flex items-center" dir="ltr">
                    {state.auth.user.iban}
                  </div>
                </div>
                <div className="text-responsive-xs text-slate-400 mt-1">
                  {t('wallet.withdrawToIban') || 'Money will be transferred to this IBAN'}
                </div>
              </div>
            )}
            
            <div>
              <label className="text-responsive-sm font-medium text-slate-300">{t('wallet.amount')}</label>
              <input 
                type="text" 
                inputMode="numeric"
                className="input w-full mt-1 text-slate-100 placeholder-slate-400"
                placeholder={t('wallet.enterAmount')}
                value={withdrawAmount ? (language === 'fa' 
                  ? toPersianNumbers(formatNumberWithCommas(withdrawAmount))
                  : formatNumberWithCommas(withdrawAmount)) : ''}
                onChange={(e) => {
                  setWithdrawAmount(sanitizeFormattedNumericInput(e.target.value))
                }}
                disabled={isLoading || !state.auth.user?.iban}
              />
              <div className="text-responsive-xs text-slate-400 mt-1">
                {t('wallet.availableBalance')}: {formatCurrency(balance, language, t('common.currency') || 'تومان', 0)}
              </div>
              <div className="text-responsive-xs text-slate-400 mt-1">
                {t('wallet.minimumWithdraw')}
              </div>
            </div>
            
            <div className="flex gap-3">
              <button 
                onClick={() => {
                  setShowWithdrawForm(false)
                  setWithdrawAmount('')
                  setError(null)
                }}
                className="btn-ghost flex-1"
                disabled={isLoading}
              >
                {t('common.cancel') || 'لغو'}
              </button>
              <button 
                onClick={handleWithdraw}
                className="btn-primary flex-1 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={
                  isLoading || 
                  !state.auth.user?.iban ||
                  !withdrawAmount || 
                  parseFormattedNumber(withdrawAmount) <= 0 || 
                  parseFormattedNumber(withdrawAmount) > balance || 
                  parseFormattedNumber(withdrawAmount) < 50000
                }
                title={!state.auth.user?.iban ? (t('wallet.ibanRequired') || 'IBAN Required') : ''}
              >
                {isLoading ? t('wallet.processing') : t('wallet.withdraw')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

