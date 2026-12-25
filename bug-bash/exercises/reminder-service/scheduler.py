class Scheduler:
    """Jobs that wait for their time. A job is a function without arguments."""

    def __init__(self):
        self.waiting = []

    def at(self, time, job):
        self.waiting.append((time, job))
        self.waiting.sort(key=lambda entry: entry[0])

    def run_due(self, now):
        """Run every job whose time has come. Returns how many there were."""
        count = 0
        for entry in self.waiting:
            time, job = entry
            if time <= now:
                self.waiting.remove(entry)
                job()
                count += 1
        return count
