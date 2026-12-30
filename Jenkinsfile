
pipeline {
    agent any

    stages {

        stage('Install Dependencies') {
            steps {
                nodejs('NodeJS-22') {
                    bat 'npm ci'
                }
            }
        }

        stage('Test Application') {
            steps {
                bat 'npm test'
            }
        }

        stage('Build Docker Image') {
            steps {
                bat 'docker build -t clouddeploy:latest .'
            }
        }

        stage('Deploy to AWS EC2') {
            steps {
                withCredentials([
                    sshUserPrivateKey(
                        credentialsId: 'ec2-ssh-key',
                        keyFileVariable: 'SSH_KEY',
                        usernameVariable: 'SSH_USER'
                    )
                ]) {
                    powershell '''
                        $ErrorActionPreference = "Stop"
                        
                      Write-Host "Fixing SSH private key permissions..."

                      icacls "$env:SSH_KEY" /inheritance:r

                     if ($LASTEXITCODE -ne 0) {
                    throw "Failed to remove inherited key permissions"
                        }

                        icacls "$env:SSH_KEY" /grant:r "*S-1-5-18:F" "*S-1-5-32-544:F"

                             if ($LASTEXITCODE -ne 0) {
                             throw "Failed to set SSH key permissions"
                           }

                        Write-Host "SSH key permissions updated successfully"

                        Write-Host "Saving Docker image..."

                        docker save -o clouddeploy-image.tar clouddeploy:latest

                        if ($LASTEXITCODE -ne 0) {
                            throw "Docker image save failed"
                        }

                        Write-Host "Transferring image to EC2..."

                        scp -i "$env:SSH_KEY" `
                            -o StrictHostKeyChecking=accept-new `
                            clouddeploy-image.tar `
                            "$env:SSH_USER@18.60.95.50:/home/ubuntu/clouddeploy-image.tar"

                        if ($LASTEXITCODE -ne 0) {
                            throw "Image transfer failed"
                        }

                        Write-Host "Deploying application..."

                        ssh -i "$env:SSH_KEY" `
                            -o StrictHostKeyChecking=accept-new `
                            "$env:SSH_USER@18.60.95.50" `
                            "sudo docker load -i /home/ubuntu/clouddeploy-image.tar && (sudo docker rm -f clouddeploy-app || true) && sudo docker run -d --restart unless-stopped --name clouddeploy-app -p 3000:3000 clouddeploy:latest && rm -f /home/ubuntu/clouddeploy-image.tar"

                        if ($LASTEXITCODE -ne 0) {
                            throw "EC2 deployment failed"
                        }

                        Remove-Item clouddeploy-image.tar -Force

                        Write-Host "Deployment completed!"
                    '''
                }
            }
        }

        stage('Verify Deployment') {
            steps {
                powershell '''
                    Start-Sleep -Seconds 5

                    $response = Invoke-RestMethod `
                        -Uri "http://18.60.95.50/health" `
                        -TimeoutSec 20

                    if ($response.status -ne "UP") {
                        throw "Application health check failed"
                    }

                    Write-Host "CloudDeploy is healthy!"
                    Write-Host $response.message
                '''
            }
        }
    }

    post {
        success {
            echo 'CloudDeploy successfully deployed to AWS EC2!'
        }

        failure {
            echo 'Deployment failed. Check Jenkins console output.'
        }
    }
}
