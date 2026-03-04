'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, signInWithGoogle, signInWithEmail, registerWithEmail, logout, resetPassword } from '@/lib/firebase';
import { UserModel } from '@/lib/types';

interface AuthContextType {
    user: User | null;
    userModel: UserModel | null;
    loading: boolean;
    signIn: (email: string, password: string) => Promise<UserModel | null>;
    signUp: (email: string, password: string, userType: 'customer' | 'provider', displayName: string) => Promise<UserModel | null>;
    signInGoogle: (userType: 'customer' | 'provider') => Promise<UserModel | null>;
    signOut: () => Promise<void>;
    sendPasswordReset: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [userModel, setUserModel] = useState<UserModel | null>(null);
    const [loading, setLoading] = useState(true);

    // Fetch user model from Firestore
    const fetchUserModel = async (uid: string): Promise<UserModel | null> => {
        try {
            const userDoc = await getDoc(doc(db, 'users', uid));
            if (userDoc.exists()) {
                const data = userDoc.data();
                return {
                    ...data,
                    uid: userDoc.id,
                    createdAt: data.createdAt?.toDate() || new Date(),
                    updatedAt: data.updatedAt?.toDate(),
                } as UserModel;
            }
            return null;
        } catch (error) {
            console.error('Error fetching user model:', error);
            return null;
        }
    };

    // Create user document in Firestore
    const createUserDoc = async (
        uid: string,
        email: string,
        userType: 'customer' | 'provider',
        displayName?: string,
        photoUrl?: string
    ): Promise<UserModel> => {
        const userData: Partial<UserModel> = {
            uid,
            email,
            userType,
            displayName: displayName || email.split('@')[0],
            photoUrl,
            createdAt: new Date(),
        };

        await setDoc(doc(db, 'users', uid), {
            ...userData,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });

        return userData as UserModel;
    };

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
            setUser(firebaseUser);

            if (firebaseUser) {
                const model = await fetchUserModel(firebaseUser.uid);
                setUserModel(model);
            } else {
                setUserModel(null);
            }

            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    const signIn = async (email: string, password: string): Promise<UserModel | null> => {
        try {
            const result = await signInWithEmail(email, password);
            const model = await fetchUserModel(result.user.uid);
            setUserModel(model);
            return model;
        } catch (error) {
            console.error('Sign in error:', error);
            throw error;
        }
    };

    const signUp = async (
        email: string,
        password: string,
        userType: 'customer' | 'provider',
        displayName: string
    ): Promise<UserModel | null> => {
        try {
            const result = await registerWithEmail(email, password);
            const model = await createUserDoc(result.user.uid, email, userType, displayName);
            setUserModel(model);
            return model;
        } catch (error) {
            console.error('Sign up error:', error);
            throw error;
        }
    };

    const signInGoogle = async (userType: 'customer' | 'provider'): Promise<UserModel | null> => {
        try {
            const result = await signInWithGoogle();
            let model = await fetchUserModel(result.user.uid);

            // If user doesn't exist, create new document
            if (!model) {
                model = await createUserDoc(
                    result.user.uid,
                    result.user.email!,
                    userType,
                    result.user.displayName || undefined,
                    result.user.photoURL || undefined
                );
            }

            setUserModel(model);
            return model;
        } catch (error) {
            console.error('Google sign in error:', error);
            throw error;
        }
    };

    const signOut = async () => {
        try {
            await logout();
            setUserModel(null);
        } catch (error) {
            console.error('Sign out error:', error);
            throw error;
        }
    };

    const sendPasswordReset = async (email: string) => {
        try {
            await resetPassword(email);
        } catch (error) {
            console.error('Password reset error:', error);
            throw error;
        }
    };

    return (
        <AuthContext.Provider value={{
            user,
            userModel,
            loading,
            signIn,
            signUp,
            signInGoogle,
            signOut,
            sendPasswordReset,
        }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
