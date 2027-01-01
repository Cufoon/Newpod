import React from 'react';
import {
  RouterProvider,
  createHashRouter,
  useParams
} from 'react-router-dom';
import ForbiddenPage from '$pages/forbidden';
import HomePage from '$pages/home';
import LoginPage from '$pages/login';
import App from './app';
import ManagePage from '$pages/manage';
import ManageRedirect from '$pages/manage/redirect';

/** 按 zoneId 重建管理页，切换域名时所有列表、勾选与筛选状态自动复位 */
const ManageRoute: React.FC = () => {
  const { zoneId } = useParams();
  return <ManagePage key={zoneId ?? ''} />;
};

const router = createHashRouter([
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'home', element: <HomePage /> },
      { path: 'forbidden', element: <ForbiddenPage /> },
      { path: 'manage/:zoneId/record', element: <ManageRoute /> },
      { path: 'manage/:zoneId', element: <ManageRedirect /> },
      { path: 'manage', element: <ManageRedirect /> }
    ]
  },
  { path: 'setting', element: <LoginPage /> },
  { path: '*', element: <ForbiddenPage /> }
]);

const RouteList: React.FC = () => <RouterProvider router={router} />;

export default RouteList;
