interface Attempts{ count: number, resetAt: number }

// Counts attempts per key in memory and refuses more once the limit is reached, until the window passes.
export class LoginLimiter{
    private readonly attempts = new Map<string, Attempts>();

    constructor(private readonly limit: number, private readonly windowMs: number){}

    // Records an attempt before the password is checked, so parallel guesses are counted too.
    tryAttempt = (key: string): boolean =>{
        const now = Date.now();
        if(this.attempts.size > 10_000){
            for(const [name, value] of this.attempts){
                if(value.resetAt <= now){
                    this.attempts.delete(name);
                }
            }
        }

        const current = this.attempts.get(key);
        if(!current || current.resetAt <= now){
            this.attempts.set(key, { count: 1, resetAt: now + this.windowMs });
            return true;
        }

        if(current.count >= this.limit){
            return false;
        }
        current.count += 1;
        return true;
    }

    // Gives one attempt back after a successful login.
    forgive = (key: string) =>{
        const current = this.attempts.get(key);
        if(current){
            current.count = Math.max(0, current.count - 1);
        }
    }

    clear = (key: string) => this.attempts.delete(key);
}
