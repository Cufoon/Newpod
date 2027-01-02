import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Footer from '$components/footer';
import Navbar from '$components/nav';
import { LoadingState } from '$components/state';
import { getAccountSelection } from '$dns/account';
import styles from './app.module.scss';

const App: React.FC = () => {
  const [init, setInit] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    let living = true;
    (async () => {
      const selection = await getAccountSelection();
      if (!living) return;
      if (selection) {
        setInit(true);
        return;
      }
      navigate('/setting');
    })();
    return () => {
      living = false;
    };
  }, [navigate]);

  if (!init) {
    return <LoadingState text='正在载入 DNS Panel...' fullscreen />;
  }

  return (
    <div className={styles.appLayout}>
      <Navbar />
      <div className={styles.appContent} key={location.pathname}>
        <Outlet />
      </div>
      <Footer />
    </div>
  );
};

export default App;
