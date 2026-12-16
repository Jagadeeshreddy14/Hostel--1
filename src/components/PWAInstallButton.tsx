import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';

export const PWAInstallButton: React.FC<{ variant?: 'outline' | 'emerald' }> = ({
  variant = 'outline',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <Button
        type="button"
        variant={variant}
        size="sm"
        onClick={() => void install()}
        className="whitespace-nowrap"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Install App</span>
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          type="button"
          variant={variant}
          size="sm"
          onClick={() => setShowIOSGuide(true)}
          className="whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Install App</span>
        </Button>

        <Dialog open={showIOSGuide} onOpenChange={setShowIOSGuide}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Install Sri Srinivasa HMS on iPhone / iPad</DialogTitle>
            </DialogHeader>
            <div className="space-y-2 text-sm text-slate-600">
              <p>
                1. Tap the <strong>Share</strong> icon in the Safari toolbar.
              </p>
              <p>
                2. Scroll down and select <strong>Add to Home Screen</strong>.
              </p>
              <p>
                3. Tap <strong>Add</strong> to launch the standalone mobile app.
              </p>
            </div>
            <div className="flex justify-end pt-2">
              <Button variant="emerald" onClick={() => setShowIOSGuide(false)}>
                Got It
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return null;
};
