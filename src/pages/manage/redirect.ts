import { useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getCurrentProvider } from '$dns/account';

const Index: React.FC = () => {
  const navigate = useNavigate();
  const { zoneId } = useParams();
  const [searchQuery] = useSearchParams();

  const target = searchQuery.get('zoneId') || searchQuery.get('domainName') || zoneId;

  useEffect(() => {
    if (!target) {
      navigate('/', { replace: true });
      return;
    }
    let raw = target.replace(/\/+$/, '');
    // 支持 web+newpod://<zoneId> 以及 web+<provider>://<domain> 唤起协议
    const schemeMatch = raw.match(/^web\+([^:]+):\/\/(.+)$/);
    if (schemeMatch) {
      raw = schemeMatch[2];
      const isPlainZoneLink = schemeMatch[1] === 'newpod';
      if (!isPlainZoneLink) {
        (async () => {
          const provider = await getCurrentProvider();
          if (provider) {
            const res = await provider.listZones();
            if (res.ok) {
              const matched = res.data.find(
                (zone) => zone.name.toLowerCase() === raw.toLowerCase()
              );
              if (matched) {
                navigate(`/manage/${encodeURIComponent(matched.id)}/record`, {
                  replace: true,
                  state: {
                    zoneId: matched.id,
                    zoneName: matched.name,
                    zoneStatus: matched.status,
                    defaultTTL: matched.defaultTTL
                  }
                });
                return;
              }
            }
          }
          navigate(`/manage/${encodeURIComponent(raw)}/record`, {
            replace: true
          });
        })();
        return;
      }
    }
    navigate(`/manage/${encodeURIComponent(raw)}/record`, { replace: true });
  }, [target, navigate]);

  return null;
};

export default Index;
