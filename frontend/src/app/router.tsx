import { createBrowserRouter, Link, Navigate } from 'react-router'
import { AppLayout } from '@/app/layout/AppLayout'
import { EmptyState } from '@/components/shared/EmptyState'
import { Button } from '@/components/ui/button'
import BackupPage from '@/pages/backup/index'
import DashboardPage from '@/pages/dashboard/index'
import DeadSeafoodPage from '@/pages/dead-seafood/index'
import CustomerDetailPage from '@/pages/partners/customer-detail'
import PartnersPage from '@/pages/partners/index'
import SupplierDetailPage from '@/pages/partners/supplier-detail'
import PricesPage from '@/pages/prices/index'
import CreateSalePage from '@/pages/sales/create'
import SaleDetailPage from '@/pages/sales/detail'
import SalesPage from '@/pages/sales/index'
import SeafoodPage from '@/pages/seafood/index'
import StatementsPage from '@/pages/statements/index'

export interface RouteHandle {
  crumb: string
  parent?: { label: string; to: string }
}

function NotFoundPage() {
  return (
    <div className="py-12">
      <EmptyState
        title="Không tìm thấy trang"
        action={
          <Button asChild>
            <Link to="/dashboard">Về tổng quan</Link>
          </Button>
        }
      />
    </div>
  )
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Navigate to="/dashboard" replace />,
  },
  {
    element: <AppLayout />,
    children: [
      {
        path: '/dashboard',
        element: <DashboardPage />,
        handle: { crumb: 'Tổng quan' } satisfies RouteHandle,
      },
      {
        path: '/partners',
        element: <PartnersPage />,
        handle: { crumb: 'Khách & xưởng' } satisfies RouteHandle,
      },
      {
        path: '/partners/customers/:id',
        element: <CustomerDetailPage />,
        handle: {
          crumb: 'Chi tiết khách hàng',
          parent: { label: 'Khách & xưởng', to: '/partners' },
        } satisfies RouteHandle,
      },
      {
        path: '/partners/suppliers/:id',
        element: <SupplierDetailPage />,
        handle: {
          crumb: 'Chi tiết xưởng',
          parent: { label: 'Khách & xưởng', to: '/partners' },
        } satisfies RouteHandle,
      },
      {
        path: '/seafood',
        element: <SeafoodPage />,
        handle: { crumb: 'Danh mục hải sản' } satisfies RouteHandle,
      },
      {
        path: '/prices',
        element: <PricesPage />,
        handle: { crumb: 'Bảng giá hằng ngày' } satisfies RouteHandle,
      },
      {
        path: '/sales',
        element: <SalesPage />,
        handle: { crumb: 'Phiếu khách' } satisfies RouteHandle,
      },
      {
        path: '/sales/create',
        element: <CreateSalePage />,
        handle: {
          crumb: 'Tạo phiếu khách',
          parent: { label: 'Phiếu khách', to: '/sales' },
        } satisfies RouteHandle,
      },
      {
        path: '/sales/:id',
        element: <SaleDetailPage />,
        handle: {
          crumb: 'Chi tiết phiếu',
          parent: { label: 'Phiếu khách', to: '/sales' },
        } satisfies RouteHandle,
      },
      {
        path: '/dead-seafood',
        element: <DeadSeafoodPage />,
        handle: { crumb: 'Phiếu cua chết' } satisfies RouteHandle,
      },
      {
        path: '/statements',
        element: <StatementsPage />,
        handle: { crumb: 'Bảng kê theo kỳ' } satisfies RouteHandle,
      },
      {
        path: '/backup',
        element: <BackupPage />,
        handle: { crumb: 'Sao lưu & dữ liệu' } satisfies RouteHandle,
      },
      {
        path: '*',
        element: <NotFoundPage />,
        handle: { crumb: 'Không tìm thấy' } satisfies RouteHandle,
      },
    ],
  },
])
